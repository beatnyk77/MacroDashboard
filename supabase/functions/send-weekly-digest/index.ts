/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, no-inner-declarations */
import { createClient } from "@supabase/supabase-js";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
        "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

function isAuthorized(req: Request): boolean {
    const cronSecret = req.headers.get("x-cron-secret");
    const expectedSecret = Deno.env.get("CRON_SECRET");
    if (expectedSecret && cronSecret && cronSecret === expectedSecret) {
        return true;
    }
    const authHeader = req.headers.get("Authorization") ?? "";
    const serviceRoleKey = (Deno.env.get("SB_SECRET_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) ?? "";
    if (serviceRoleKey && authHeader === `Bearer ${serviceRoleKey}`) {
        return true;
    }
    return false;
}

/**
 * send-weekly-digest
 * Scheduled (Sundays 13:00 UTC). Detects the most recent weekly_regime_digests
 * edition; if it hasn't already been emailed (digest_sends log), sends it to all
 * confirmed subscribers via Resend and records the send. Idempotent — safe to
 * re-run; it will no-op once an edition has gone out.
 */

interface ChinaDebtSection {
    headline?: string;
    summary?: string;
}

interface WeeklyDigest {
    week_ending_date: string;
    executive_summary: string;
    holistic_narrative: string;
    what_to_watch: string[];
    china_debt_section?: ChinaDebtSection;
}

function esc(s: string): string {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&#39;");
}

const BASE_URL = "https://graphiquestor.com";
const UTM = "utm_source=newsletter&utm_medium=email&utm_campaign=weekly-digest";

function buildHtml(digest: WeeklyDigest, manageToken: string): string {
    const narrativeUrl = `${BASE_URL}/weekly-narrative/${digest.week_ending_date}?${UTM}`;
    const shareText = encodeURIComponent(`Weekly Macro Regime Digest — week ending ${digest.week_ending_date}`);
    const shareUrl = encodeURIComponent(`${BASE_URL}/weekly-narrative/${digest.week_ending_date}?utm_source=share&utm_medium=email`);
    const manageBase = `${BASE_URL}/subscribe/manage/?token=${encodeURIComponent(manageToken)}`;
    const watch = (digest.what_to_watch ?? [])
        .map((w) => `<li style="margin-bottom:8px;color:#475569;">${esc(w)}</li>`)
        .join("");
    return `
        <div style="font-family:ui-sans-serif,system-ui,sans-serif;max-width:560px;margin:0 auto;">
            <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#2563eb;font-weight:900;margin-bottom:8px;">Weekly Regime Digest</div>
            <h1 style="font-size:22px;font-weight:800;color:#0f172a;margin:0 0 16px;">Week ending ${esc(digest.week_ending_date)}</h1>
            <p style="font-size:15px;line-height:1.6;color:#334155;">${esc(digest.executive_summary)}</p>
            <p style="font-size:14px;line-height:1.6;color:#475569;">${esc(digest.holistic_narrative)}</p>
            ${digest.china_debt_section?.headline ? `<h3 style="font-size:13px;text-transform:uppercase;letter-spacing:0.08em;color:#b45309;">China Public Sector Debt</h3><p style="font-size:14px;line-height:1.6;color:#334155;font-weight:600;">${esc(digest.china_debt_section.headline)}</p><p style="font-size:13px;line-height:1.6;color:#475569;">${esc(digest.china_debt_section.summary ?? "")}</p>` : ""}
            ${watch ? `<h3 style="font-size:13px;text-transform:uppercase;letter-spacing:0.08em;color:#0f172a;">What to Watch</h3><ul style="padding-left:18px;font-size:14px;">${watch}</ul>` : ""}
            <p style="margin:24px 0;">
                <a href="${narrativeUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;font-size:13px;font-weight:800;text-decoration:none;padding:10px 20px;border-radius:8px;">Read on the terminal →</a>
            </p>
            <p style="font-size:12px;color:#64748b;">
                Useful? <a href="https://twitter.com/intent/tweet?text=${shareText}&url=${shareUrl}" style="color:#2563eb;font-weight:700;">Share on X</a>
                · Forwarded this? <a href="${BASE_URL}/?utm_source=newsletter&utm_medium=email&utm_campaign=forward#newsletter" style="color:#2563eb;font-weight:700;">Subscribe free</a>
            </p>
            <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0;" />
            <p style="font-size:12px;color:#94a3b8;">
                You're receiving this because you confirmed your subscription at graphiquestor.com.
                <a href="${manageBase}&action=cadence_both" style="color:#64748b;">Also get the daily brief</a>
                · <a href="${manageBase}&action=unsubscribe" style="color:#64748b;">Unsubscribe</a>
            </p>
        </div>
    `;
}

Deno.serve(async (req: Request) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    if (!isAuthorized(req)) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
    }

    try {
        const supabase = createClient(
            Deno.env.get("SUPABASE_URL") ?? "",
            (Deno.env.get("SB_SECRET_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) ?? ""
        );

        // 1. Latest weekly digest edition.
        const { data: digest, error: digestError } = await supabase
            .from("weekly_regime_digests")
            .select("week_ending_date, executive_summary, holistic_narrative, what_to_watch, china_debt_section")
            .order("week_ending_date", { ascending: false })
            .limit(1)
            .single();

        if (digestError && digestError.code !== "PGRST116") throw digestError;
        if (!digest) {
            return new Response(JSON.stringify({ success: true, message: "No digest available." }), {
                headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
        }

        // 2. Idempotency — has this edition already been sent?
        const { data: alreadySent } = await supabase
            .from("digest_sends")
            .select("week_ending_date")
            .eq("week_ending_date", digest.week_ending_date)
            .maybeSingle();

        if (alreadySent) {
            return new Response(
                JSON.stringify({ success: true, message: `Digest ${digest.week_ending_date} already sent.` }),
                { headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        // 3. Confirmed weekly-cadence subscribers (tokens needed for manage links).
        const { data: subscribers, error: subError } = await supabase
            .from("subscribers")
            .select("email, confirm_token")
            .eq("status", "confirmed")
            .in("cadence", ["weekly", "both"]);

        if (subError) throw subError;

        const recipients = (subscribers ?? []) as { email: string; confirm_token: string }[];
        if (recipients.length === 0) {
            return new Response(JSON.stringify({ success: true, message: "No confirmed subscribers yet." }), {
                headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
        }

        // 4. Send via Resend.
        const resendApiKey = Deno.env.get("RESEND_API_KEY");
        if (!resendApiKey) {
            return new Response(JSON.stringify({ error: "RESEND_API_KEY not configured." }), {
                status: 500,
                headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
        }

        const subject = `Weekly Regime Digest — week ending ${digest.week_ending_date}`;

        // Per-recipient batch sends (Resend /emails/batch, 100 per call) so each
        // email carries a personal unsubscribe / cadence-management link.
        const CHUNK = 100;
        let sent = 0;
        let failed = 0;
        for (let i = 0; i < recipients.length; i += CHUNK) {
            const chunk = recipients.slice(i, i + CHUNK);
            const payload = chunk.map((r) => ({
                from: "GraphiQuestor <digest@graphiquestor.com>",
                to: [r.email],
                subject,
                html: buildHtml(digest as WeeklyDigest, r.confirm_token),
            }));
            const res = await fetch("https://api.resend.com/emails/batch", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${resendApiKey}`,
                },
                body: JSON.stringify(payload),
            });
            if (res.ok) {
                sent += chunk.length;
            } else {
                failed += chunk.length;
                console.error("Resend batch send failed:", await res.text());
            }
        }

        // 5. Only mark the edition sent on FULL success. If any chunk failed, do
        //    not write the idempotency row and return an error so the scheduler
        //    retries on the next run (rather than silently dropping recipients).
        if (failed > 0 || sent === 0) {
            return new Response(
                JSON.stringify({
                    error: `Incomplete send for ${digest.week_ending_date}: ${sent} sent, ${failed} failed. Not recorded; will retry.`,
                }),
                { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        await supabase
            .from("digest_sends")
            .insert({ week_ending_date: digest.week_ending_date, recipient_count: sent });

        return new Response(
            JSON.stringify({ success: true, week_ending_date: digest.week_ending_date, recipients: sent }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    } catch (error: unknown) {
        return new Response(JSON.stringify({ error: (error as Error).message }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
    }
});
