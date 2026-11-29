import { NextResponse } from 'next/server';
import {workspaceAccess,requireLease,apiError} from '@/lib/workspace/access';
import {sendLeaseSms} from '@/lib/workspace/sms';
import {escapeHtml} from '@/lib/workspace/email';
import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

export async function POST(req: Request) {
  try {
    const {db:supabase,user}=await workspaceAccess(req);
    const {lease_id,sendEmail=true,sendSMS=true}=await req.json();
    const lease=await requireLease(supabase,user,lease_id,'write');
    if(lease.user_id!==user.id)throw new Response('Only the landlord can invite tenants.',{status:403});
    const tenant_email=lease.email,tenant_name=lease.tenant_name || '';
    if(typeof tenant_email!=='string'||!tenant_email.trim())throw new Response('Add the tenant email to their tenancy record first.',{status:409});
    const landlordProfile = lease?.user_id
      ? await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', lease.user_id)
          .single()
          .then(r => r.data)
      : null;

    const landlordName = landlordProfile?.full_name || 'Your landlord';
    const propertyAddress = lease?.property || '';
    const monthlyRent = lease?.rent ? '$' + Number(lease.rent).toLocaleString() + '/mo' : '';


    const { data, error } = await supabase.auth.admin.generateLink({
      type: 'magiclink',
      email: tenant_email,
      options: {
        redirectTo: 'https://keywise.app/?tenant=true',
      },
    });

    if (error) {
      console.error('[invite-tenant] Invitation link generation failed.');
      throw new Response('Unable to prepare the tenant invitation. Please retry.',{status:503});
    }

    const magicLink = data.properties?.action_link;

    // Send branded email via Resend
    let sentEmail = false;
    if (magicLink && sendEmail) {
      const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f6f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f9;padding:40px 0;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.08);">
        <!-- Header -->
        <tr>
          <td style="background:#0f2942;padding:32px 40px;text-align:center;">
            <div style="font-size:22px;font-weight:700;color:#ffffff;letter-spacing:-0.3px;">Keywise</div>
            <div style="font-size:12px;color:#5fb3b3;margin-top:4px;letter-spacing:0.5px;">PROPERTY MANAGEMENT, MADE INTELLIGENT</div>
          </td>
        </tr>
        <!-- Body -->
        <tr>
          <td style="padding:40px 40px 32px;">
            <p style="margin:0 0 8px;font-size:16px;color:#6b7280;">Hi${tenant_name ? ' ' + escapeHtml(tenant_name) : ''},</p>
            <h1 style="margin:0 0 24px;font-size:24px;font-weight:700;color:#0f2942;line-height:1.3;">
              ${escapeHtml(landlordName)} invited you to manage your lease online
            </h1>
            ${propertyAddress ? `<div style="background:#f4f6f9;border-radius:8px;padding:16px 20px;margin-bottom:24px;">
              <div style="font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;">Property</div>
              <div style="font-size:15px;color:#0f2942;font-weight:600;">${escapeHtml(propertyAddress)}</div>
              ${monthlyRent ? `<div style="font-size:14px;color:#5fb3b3;margin-top:2px;">${monthlyRent}</div>` : ''}
            </div>` : ''}
            <p style="margin:0 0 28px;font-size:15px;color:#4b5563;line-height:1.6;">
              With Keywise you can view your lease, pay rent online, submit maintenance requests, and message your landlord — all in one place.
            </p>
            <table cellpadding="0" cellspacing="0" width="100%">
              <tr><td align="center">
                <a href="${magicLink}" style="display:inline-block;background:#5fb3b3;color:#ffffff;text-decoration:none;font-size:16px;font-weight:600;padding:14px 40px;border-radius:8px;letter-spacing:0.2px;">
                  Get Started →
                </a>
              </td></tr>
            </table>
            <p style="margin:28px 0 0;font-size:13px;color:#9ca3af;text-align:center;line-height:1.5;">
              This link expires in 24 hours. If you didn't expect this email, you can safely ignore it.<br>
              Or copy this link: <a href="${magicLink}" style="color:#5fb3b3;word-break:break-all;">${magicLink}</a>
            </p>
          </td>
        </tr>
        <!-- Footer -->
        <tr>
          <td style="background:#f9fafb;padding:20px 40px;border-top:1px solid #e5e7eb;text-align:center;">
            <p style="margin:0;font-size:12px;color:#9ca3af;">
              Keywise · Property management, made intelligent<br>
              <a href="https://keywise.app" style="color:#5fb3b3;text-decoration:none;">keywise.app</a>
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

      try {
        const { error: emailError } = await resend.emails.send({
          from: 'Keywise <noreply@keywise.app>',
          to: tenant_email,
          subject: `${escapeHtml(landlordName)} invited you to pay rent on Keywise`,
          html,
        });
        if (emailError) {
          console.error('[invite-tenant] Provider did not confirm acceptance.');
        } else {
          sentEmail = true;
        }
      } catch (emailErr: any) {
        console.error('[invite-tenant] Invitation delivery is unconfirmed.');
      }
    }

    // Send SMS if phone exists
    let sentSms = false;
    let sentToPhone: string | null = null;

    if(lease.phone && magicLink && sendSMS) {
      try {
        const result=await sendLeaseSms(supabase,user,{lease_id,to_role:'tenant',message:`Hi ${tenant_name || 'there'}! ${landlordName} invited you to Keywise. ${magicLink}`});
        sentSms=result.success;sentToPhone=result.phone;
      }catch { /* Email may still have been accepted; no consent bypass for invitations. */ }
    }
    if(!sentEmail && !sentSms)throw new Response('Invitation delivery is unconfirmed. Check the email address and SMS consent before retrying.',{status:503});

    // Mark the lease as invited
    const { error: updateError } = await supabase
      .from('leases')
      .update({
        invite_sent: true,
        invite_sent_at: new Date().toISOString(),
      })
      .eq('id', lease_id);

    if (updateError) {
      throw new Response('Invitation was accepted by the provider; its saved status is unconfirmed. Refresh before retrying.',{status:503});
    }


    return NextResponse.json({
      success: true,
      magic_link: magicLink,
      status: 'provider_accepted',
      sent_email: sentEmail,
      sent_sms: sentSms,
      phone: sentToPhone,
    });
  } catch (err: any) {
    return apiError(err);
  }
}
