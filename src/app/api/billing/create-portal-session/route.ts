import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { resolveTrustedAppOrigin } from '@/lib/trusted-origin'
import { resolveEmployerSeatAccess } from '@/lib/employer-rbac'
import { readEmployerRbacPolicyVault } from '@/lib/employer-rbac-vault'
import Stripe from 'stripe'

export async function POST(req: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const audience = body?.audience === 'employer' ? 'employer' : 'candidate'

    const stripeKey =
      process.env.STRIPE_SECRET_KEY || process.env.STRIPE_IDENTITY_SECRET_KEY || ''
    if (!stripeKey) {
      return NextResponse.json(
        {
          error:
            'STRIPE_SECRET_KEY is not configured in .env.local yet. Use the local test-drive controls on this page to switch plans locally.',
        },
        { status: 400 }
      )
    }

    const stripe = new Stripe(stripeKey, {
      apiVersion: '2026-09-30.endive' as any,
    })

    const origin = resolveTrustedAppOrigin(req)
    let stripeCustomerId: string | null = null

    if (audience === 'employer') {
      const { data: member } = await supabase
        .from('organization_members')
        .select('organization_id, role')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()

      if (!member?.organization_id) {
        return NextResponse.json(
          { error: 'Forbidden: Employer workspace membership is required to manage billing.' },
          { status: 403 }
        )
      }

      const [{ data: org }, policyVault] = await Promise.all([
        supabase
          .from('organizations')
          .select('stripe_customer_id, name, description')
          .eq('id', member.organization_id)
          .maybeSingle(),
        readEmployerRbacPolicyVault(String(member.organization_id)),
      ])

      const seatAccess = resolveEmployerSeatAccess({
        memberRole: member.role,
        userId: user.id,
        userEmail: user.email,
        orgDescription: org?.description,
        policyVault,
      })

      if (!seatAccess.capabilities.canManageTeamAndBilling) {
        return NextResponse.json(
          {
            error:
              'Forbidden: Ask a Workspace Admin to manage billing or open the Stripe billing portal.',
          },
          { status: 403 }
        )
      }

      if (org?.stripe_customer_id) {
        stripeCustomerId = org.stripe_customer_id
      }
    } else {
      const { data: profile } = await supabase
        .from('profiles')
        .select('structured_skills')
        .eq('id', user.id)
        .maybeSingle()

      const skills = Array.isArray(profile?.structured_skills)
        ? profile.structured_skills
        : []
      const meta = skills.find(
        (item: any) => item && typeof item === 'object' && item._ss_meta
      )
      if (meta?.stripeCustomerId) {
        stripeCustomerId = meta.stripeCustomerId
      }
    }

    // Fallback: search existing Stripe Customers by email or create one so Portal works seamlessly in Test/Live
    if (!stripeCustomerId && user.email) {
      const existingCustomers = await stripe.customers.list({
        email: user.email,
        limit: 1,
      })
      if (existingCustomers.data.length > 0) {
        stripeCustomerId = existingCustomers.data[0].id
      } else {
        const createdCustomer = await stripe.customers.create({
          email: user.email,
          metadata: {
            userId: user.id,
            audience,
          },
        })
        stripeCustomerId = createdCustomer.id
      }
    }

    if (!stripeCustomerId) {
      return NextResponse.json(
        {
          error:
            'No active Stripe billing profile found for your account yet. Subscribe to a plan first or use the local test-drive controls below.',
        },
        { status: 400 }
      )
    }

    const returnUrl =
      audience === 'employer'
        ? `${origin}/dashboard/employer/membership`
        : `${origin}/dashboard/membership`

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: stripeCustomerId,
      return_url: returnUrl,
    })

    return NextResponse.json({ url: portalSession.url })
  } catch (error: any) {
    console.error('Stripe Customer Portal Error:', error)
    return NextResponse.json(
      {
        error:
          error.message ||
          'Unable to open Stripe Customer Portal. Ensure the Customer Portal is saved in your Stripe Dashboard settings.',
      },
      { status: 500 }
    )
  }
}
