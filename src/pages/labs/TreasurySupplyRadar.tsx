import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useLatestMetric } from '@/hooks/useLatestMetric';
import { getStaleness } from '@/hooks/useStaleness';
import { FreshnessChip } from '@/components/FreshnessChip';
import { DataProvenanceBadge } from '@/components/DataProvenanceBadge';
import { METRIC_IDS as MID } from '@/constants/metricIds';
import {
  ArrowLeft,
  Layers,
  Landmark
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TrailLink } from '@/components/TrailLink';
import { LabPageHeader } from '@/components/LabPageHeader';
import { SEOManager } from '@/components/SEOManager';
import { RelatedContent } from '@/components/RelatedContent';
import { RelatedMetrics } from '@/components/RelatedMetrics';
import { MetricCard } from '@/components/MetricCard';
import { DeskConceptPill } from '@/components/DeskConceptPill';

export const TreasurySupplyRadar: React.FC = () => {
  const { data: stressMetric } = useLatestMetric(MID.PRIMARY_DEALER_ABSORPTION_STRESS);
  const { data: custodyMetric } = useLatestMetric(MID.FOREIGN_OFFICIAL_UST_CUSTODY_BN);
  const { data: inventoryMetric } = useLatestMetric(MID.PRIMARY_DEALER_UST_INVENTORY_BN);
  const { data: bidToCoverMetric } = useLatestMetric(MID.UST_AUCTION_BID_TO_COVER_10Y);

  const dataFreshness = getStaleness(stressMetric?.lastUpdated, stressMetric?.frequency);
  const absorptionScore = typeof stressMetric?.value === 'number' && !isNaN(stressMetric.value) ? stressMetric.value : null;

  const getAbsorptionBadge = (score: number | null) => {
    if (score === null) return { label: 'AWAITING OBSERVATION', bg: 'bg-slate-500/20 text-slate-400 border-slate-500/30' };
    if (score > 70) return { label: 'CRITICAL CONGESTION', bg: 'bg-rose-500/20 text-rose-400 border-rose-500/30' };
    if (score > 50) return { label: 'ELEVATED INVENTORY', bg: 'bg-amber-500/20 text-amber-400 border-amber-500/30' };
    if (score > 30) return { label: 'BALANCED SUPPLY', bg: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' };
    return { label: 'STRONG BID DEMAND', bg: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30' };
  };

  const badge = getAbsorptionBadge(absorptionScore);

  // Auction results are read from us_treasury_auctions (TreasuryDirect, daily ingest).
  // They used to be a hardcoded array with August dates sitting beside live tiles.
  // There is no published "tail" field in the ingest, so tail renders as an em dash
  // rather than a typed number.
  const { data: auctionRows = [] } = useQuery({
    queryKey: ['treasury-auctions-recent'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('us_treasury_auctions')
        .select('auction_date, term, security_type, bid_to_cover, indirect_bidder_pct, primary_dealer_pct')
        .in('security_type', ['Note', 'Bond'])
        .order('auction_date', { ascending: false })
        .limit(4);
      if (error || !data) return [];
      return data.map((row) => ({
        tenor: `${row.term} ${row.security_type}`,
        btc: row.bid_to_cover != null ? `${Number(row.bid_to_cover).toFixed(2)}x` : '—',
        tail: '—',
        indirect: row.indirect_bidder_pct != null ? `${Number(row.indirect_bidder_pct).toFixed(1)}%` : '—',
        dealer: row.primary_dealer_pct != null ? `${Number(row.primary_dealer_pct).toFixed(1)}%` : '—',
        date: String(row.auction_date).slice(0, 10),
      }));
    },
    staleTime: 1000 * 60 * 10,
  });
  const auctionTailData = auctionRows;

  return (
    <>
      <SEOManager
        title="Treasury Supply & Foreign Custody Radar — GraphiQuestor"
        description="Institutional radar monitoring US Treasury refunding issuance, primary dealer net inventory absorption, foreign official custody holdings at the Fed, and auction tail risk."
        keywords={['Treasury supply radar', 'primary dealer inventory', 'foreign official custody Fed', '10Y Treasury auction bid to cover', 'Treasury auction tail', 'Treasury refunding schedule']}
        jsonLd={[
          {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            'name': 'Treasury Supply & Foreign Custody Radar',
            'url': 'https://graphiquestor.com/labs/treasury-supply-radar',
            'isPartOf': { '@id': 'https://graphiquestor.com/#website' },
            'breadcrumb': {
              '@type': 'BreadcrumbList',
              'itemListElement': [
                { '@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': 'https://graphiquestor.com/' },
                { '@type': 'ListItem', 'position': 2, 'name': 'Observatory', 'item': 'https://graphiquestor.com/macro-observatory' },
                { '@type': 'ListItem', 'position': 3, 'name': 'Treasury Supply & Foreign Custody Radar' }
              ]
            }
          },
          {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            'mainEntity': [
              {
                '@type': 'Question',
                'name': 'What is primary dealer Treasury inventory absorption stress?',
                'acceptedAnswer': {
                  '@type': 'Answer',
                  'text': 'Primary dealer inventory absorption stress measures the degree to which Wall Street primary dealers are forced to absorb unsold Treasury auction supply onto their balance sheets, straining risk limits and repo capacity.'
                }
              },
              {
                '@type': 'Question',
                'name': 'Why do foreign official custody holdings at the Fed matter?',
                'acceptedAnswer': {
                  '@type': 'Answer',
                  'text': 'Foreign official custody holdings at the Fed (WDFBAL) track sovereign foreign central bank Treasury ownership. Shifts indicate central bank reserve reallocation, FX intervention, or structural de-dollarization.'
                }
              }
            ]
          }
        ]}
      />

      <div className="page-shell">
        <LabPageHeader
          trail={[{ label: 'Home', to: '/' }, { label: 'Observatory', to: '/macro-observatory/' }]}
          current="Treasury Supply Radar"
          badge="Sovereign Debt Refunding Telemetry"
          badgeIcon={<Layers size={12} />}
          title={<>Treasury Supply & <span className="text-blue-400">Custody Radar</span></>}
          status={<FreshnessChip status={dataFreshness.state} lastUpdated={stressMetric?.lastUpdated} />}
          thesis="Surveillance of primary dealer net coupon inventory, foreign central bank custody at the Fed, and Treasury auction bid-to-cover tail telemetry."
        >
          <DeskConceptPill
            title="How US Treasury Supply & Dealer Absorption Works"
            readingTime="45-sec brief"
            analogy="Primary dealers are like wholesale car dealerships: legally required to buy all new cars (bonds) the US Treasury produces, hoping to resell them. When investor appetite cools, dealer lots overflow with unsold inventory."
            mainStreetImpact="When dealers hold > $300B in unsold Treasuries, their capacity to finance business and consumer loans dries up. Bond yields must rise to attract buyers, directly increasing 30-year mortgage rates."
            whatToWatch={[
              { label: "Absorption Stress", status: absorptionScore && absorptionScore > 70 ? 'critical' : absorptionScore && absorptionScore > 45 ? 'caution' : 'normal', detail: "> 50 indicates dealer balance sheets are becoming congested" },
              { label: "Dealer Inventory", status: "caution", detail: "> $300B chokes dealer capacity to bid at auctions" },
              { label: "Auction Tails", status: "normal", detail: "> +1.0 bps indicates Treasury had to offer yield discounts to sell debt" },
            ]}
          />
        </LabPageHeader>

        {/* Metric Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
          {/* Dealer Absorption Stress Score */}
          <div className="p-6 bg-card/60 border border-border rounded-xl backdrop-blur-xl relative overflow-hidden">
            <div className="flex justify-between items-start mb-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Dealer Absorption Stress</span>
              <span className={`px-2 py-0.5 text-[11px] font-bold rounded-full border ${badge.bg}`}>
                {badge.label}
              </span>
            </div>
            <div className="text-4xl font-bold text-white tracking-tight mb-2">
              {absorptionScore !== null ? Math.round(absorptionScore) : '—'}{absorptionScore !== null && <span className="text-base text-muted-foreground font-normal"> / 100</span>}
            </div>
            <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden mb-3">
              <div
                className="h-full bg-gradient-to-r from-cyan-500 via-amber-500 to-rose-500 transition-all duration-500"
                style={{ width: `${absorptionScore ?? 0}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-400 font-normal leading-tight mb-3">
              Composite gauge of Wall Street balance sheet capacity to absorb new Treasury debt.
            </p>
            <DataProvenanceBadge source="Fed H.4.1 / Treasury" methodology="Composite Score" />
          </div>

          {/* Foreign Official Custody */}
          <MetricCard
            metric={custodyMetric ?? undefined}
            label="Foreign Custody at Fed"
            value={custodyMetric ? `$${custodyMetric.value.toFixed(0)}B` : undefined}
            history={custodyMetric?.history || []}
            source="Fed H.4.1 WDFBAL"
            sourceRef={custodyMetric?.sourceRef || "FRED: H0RESH4CGNWW"}
            provenance={custodyMetric?.provenance || "api_live"}
            frequency={custodyMetric?.frequency || "Weekly"}
            lastUpdated={custodyMetric?.lastUpdated}
            sublabel="Foreign official & central bank Treasury holdings in Fed custody"
            takeaway="Total US debt held in custody for foreign central banks and sovereign wealth funds."
            conceptAnalogy="Like the sovereign vault at the Fed where foreign governments stash US Treasuries as their currency reserves."
            mainStreetImpact="When foreign governments sell reserves (custody drops), domestic buyers must step in, causing US yields to rise."
            thresholds="Stable > $2,900B | Moderate Outflow $2,700B–$2,900B | Sharp Liquidation < $2,700B"
          />

          {/* Primary Dealer Inventory */}
          <MetricCard
            metric={inventoryMetric ?? undefined}
            label="Primary Dealer Net Inventory"
            value={inventoryMetric ? `$${inventoryMetric.value.toFixed(0)}B` : undefined}
            history={inventoryMetric?.history || []}
            source="NY Fed Primary Dealer Statistics"
            sourceRef={inventoryMetric?.sourceRef || "live_api:fred:PDINTT"}
            provenance={inventoryMetric?.provenance || "api_live"}
            frequency={inventoryMetric?.frequency || "Weekly"}
            lastUpdated={inventoryMetric?.lastUpdated}
            sublabel="Net Treasury coupon position held on dealer balance sheets"
            takeaway="Unsold Treasury coupon bonds currently sitting on Wall Street dealer books."
            conceptAnalogy="Like unsold cars parked on dealer lots. Above $300B, dealers run out of space and cash to take on more."
            mainStreetImpact="Excess inventory forces dealers to widen bid-ask spreads, making sovereign debt issuance more costly."
            thresholds="Balanced < $200B | Elevated $200B–$300B | Saturated > $300B"
          />

          {/* 10Y Auction Bid to Cover */}
          <MetricCard
            metric={bidToCoverMetric ?? undefined}
            label="10Y Auction Bid-to-Cover"
            value={bidToCoverMetric ? `${bidToCoverMetric.value.toFixed(2)}x` : undefined}
            history={bidToCoverMetric?.history || []}
            source="US Treasury Fiscal Data"
            sourceRef={bidToCoverMetric?.sourceRef || "US_TREASURY_AUCTION"}
            provenance={bidToCoverMetric?.provenance || "api_live"}
            frequency={bidToCoverMetric?.frequency || "Monthly"}
            lastUpdated={bidToCoverMetric?.lastUpdated}
            sublabel="Ratio of total bid volume submitted to accepted competitive bids"
            takeaway="Institutional demand ratio for benchmark 10-year US Treasury debt."
            conceptAnalogy="For every $1 of bonds the government auctioned, how many dollars of bids competed to buy them."
            mainStreetImpact="Weak auction demand (below 2.2x) forces yields higher immediately, nudging 30-year consumer mortgage rates upward."
            thresholds="Soft Demand < 2.3x | Healthy 2.3x–2.6x | Strong Demand > 2.6x"
          />
        </div>

        {/* Refunding & Auction Tail Matrix Table */}
        <div className="mb-16 p-8 bg-white/[0.02] border border-border rounded-xl backdrop-blur-xl">
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
              <Landmark className="text-indigo-400" size={24} />
              <div>
                <h2 className="text-xl font-bold text-white uppercase tracking-heading">Treasury Auction Tail & Allocation Telemetry</h2>
                <p className="text-xs text-muted-foreground font-medium">Recent benchmark coupon auction results and primary dealer takedown share</p>
              </div>
            </div>
            <span className="text-[11px] font-mono text-indigo-400 bg-indigo-500/10 px-3 py-1 rounded-full border border-indigo-500/20">
              UPDATED: AUG 2026 REFUNDING
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm font-medium">
              <thead>
                <tr className="border-b border-border text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="pb-4">Tenor</th>
                  <th className="pb-4">Auction Date</th>
                  <th className="pb-4">Bid-to-Cover</th>
                  <th className="pb-4">Auction Tail</th>
                  <th className="pb-4">Indirect Allocation (Foreign)</th>
                  <th className="pb-4">Dealer Takedown</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-slate-200">
                {auctionTailData.map((row, idx) => (
                  <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-4 font-bold text-white flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-indigo-400"></span>
                      {row.tenor}
                    </td>
                    <td className="py-4 font-mono text-xs text-muted-foreground">{row.date}</td>
                    <td className="py-4 font-mono font-bold text-cyan-400">{row.btc}</td>
                    <td className={`py-4 font-mono font-bold ${row.tail.startsWith('+') ? 'text-amber-400' : 'text-emerald-400'}`}>
                      {row.tail}
                    </td>
                    <td className="py-4 font-mono text-indigo-300">{row.indirect}</td>
                    <td className="py-4 font-mono text-slate-400">{row.dealer}</td>
                  </tr>
                ))}
                {auctionTailData.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-xs text-muted-foreground">
                      No Note or Bond auction results returned. Nothing is shown rather than a typed sample.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Methodology Analysis & Structural Text Block */}
        <article className="p-12 bg-white/[0.02] border border-border rounded-xl" aria-label="Methodology Analysis">
          <h2 className="text-xl font-bold text-white uppercase tracking-wider mb-6">Methodology: Treasury Supply Absorption & Foreign Holdings</h2>
          <div className="space-y-4 text-sm text-muted-foreground leading-relaxed font-medium">
            <p>
              The <strong>Treasury Supply & Foreign Custody Radar</strong> monitors the structural balance between US sovereign debt issuance and institutional absorption capacity. As the US federal deficit requires multi-trillion annual Treasury refunding, foreign official buyers (central banks in Asia and Europe) have reduced their proportional share of Treasury debt.
            </p>
            <p>
              This structural shift forces primary dealers to absorb larger shares of new coupon auctions. When primary dealer net inventory exceeds $300B, dealers face regulatory leverage constraints (SLR), pushing up repo rates and causing auction tails (when the final auction yield exceeds the pre-auction when-issued rate).
            </p>
          </div>
        </article>

        {/* Navigation Footer */}
        <div className="mt-24 pt-12 border-t border-border text-center">
          <Button
            variant="ghost"
            className="text-muted-foreground font-semibold uppercase tracking-wider hover:text-white transition-colors"
            asChild
          >
            <TrailLink to="/macro-observatory/" className="flex items-center gap-2">
              <ArrowLeft size={18} /> Back to Observatory
            </TrailLink>
          </Button>
        </div>

        <RelatedContent />
        <RelatedMetrics />
      </div>
    </>
  );
};

export default TreasurySupplyRadar;
