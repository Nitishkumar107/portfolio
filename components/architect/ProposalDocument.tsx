import {
  Document,
  Link,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import { pdfText } from "@/components/resume/ResumeDocument";
import { groupByLayer } from "@/lib/architecture";
import type { Proposal } from "@/lib/proposal";

const ACCENT = "#5b21b6";
const MUTED = "#555555";
const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

const s = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingBottom: 44,
    paddingHorizontal: 42,
    fontFamily: "Helvetica",
    fontSize: 9.5,
    lineHeight: 1.4,
    color: "#111",
  },
  kicker: {
    fontSize: 8,
    color: ACCENT,
    textTransform: "uppercase",
    letterSpacing: 1.2,
  },
  title: {
    fontSize: 19,
    fontFamily: "Helvetica-Bold",
    lineHeight: 1.2,
    marginTop: 4,
  },
  meta: { fontSize: 8.5, color: MUTED, marginTop: 4 },
  summary: { marginTop: 10, fontSize: 10.5 },
  section: { marginTop: 14 },
  h2: {
    fontSize: 10.5,
    fontFamily: "Helvetica-Bold",
    color: ACCENT,
    textTransform: "uppercase",
    letterSpacing: 1,
    borderBottomWidth: 0.75,
    borderBottomColor: "#ddd",
    paddingBottom: 3,
    marginBottom: 6,
  },
  row: { flexDirection: "row" },
  bullet: { flexDirection: "row", marginTop: 2, paddingRight: 6 },
  dot: { width: 10 },
  flex: { flex: 1 },
  bold: { fontFamily: "Helvetica-Bold" },
  muted: { color: MUTED },
  // architecture: one band per layer, components as boxes
  layer: { flexDirection: "row", alignItems: "center", marginBottom: 5 },
  layerLabel: {
    width: 78,
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: MUTED,
    textTransform: "uppercase",
  },
  boxes: { flex: 1, flexDirection: "row", flexWrap: "wrap" },
  box: {
    borderWidth: 0.75,
    borderColor: ACCENT,
    borderRadius: 3,
    paddingVertical: 3,
    paddingHorizontal: 6,
    marginRight: 4,
    marginBottom: 3,
    fontSize: 8.5,
    backgroundColor: "#f5f3ff",
  },
  arrow: {
    marginLeft: 120,
    width: 1,
    height: 6,
    backgroundColor: ACCENT,
    marginBottom: 4,
  },
  priceBox: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: ACCENT,
    borderRadius: 4,
    padding: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  price: {
    fontSize: 18,
    lineHeight: 1.25,
    marginBottom: 2,
    fontFamily: "Helvetica-Bold",
    color: ACCENT,
  },
  factor: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 0.5,
    borderBottomColor: "#eee",
    paddingVertical: 2,
  },
  phase: { marginBottom: 6 },
  cta: {
    marginTop: 16,
    padding: 10,
    backgroundColor: "#f5f3ff",
    borderRadius: 4,
  },
  footer: {
    position: "absolute",
    bottom: 16,
    left: 42,
    right: 42,
    fontSize: 7.5,
    color: "#999",
  },
});

function Bullets({ items }: { items: string[] }) {
  return (
    <>
      {items.map((t) => (
        <View key={t} style={s.bullet}>
          <Text style={s.dot}>•</Text>
          <Text style={s.flex}>{pdfText(t)}</Text>
        </View>
      ))}
    </>
  );
}

export function ProposalDocument({
  proposal,
  author,
  siteUrl,
}: {
  proposal: Proposal;
  author: { name: string; headline?: string; email?: string };
  siteUrl: string;
}) {
  const { brief, estimate, roi, intake } = proposal;
  const layers = groupByLayer(brief.components);
  const totalWeeks = brief.phases.reduce((n, p) => n + p.weeks, 0);
  const date = new Date(proposal.createdAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <Document
      title={pdfText(brief.title)}
      author={author.name}
      subject="AI solution proposal"
    >
      <Page size="A4" style={s.page}>
        {/* Fixed elements go first so react-pdf repeats them on every page */}
        <Text style={s.footer} fixed>
          {`Indicative estimate from your description (${pdfText(intake.users)} users, ${pdfText(intake.timeline)}). The final price follows a short scoping call.`}
        </Text>
        <Text style={s.kicker}>
          AI solution proposal · {pdfText(proposal.service.title)}
        </Text>
        <Text style={s.title}>{pdfText(brief.title)}</Text>
        <Text style={s.meta}>
          Prepared by {pdfText(author.name)}
          {author.headline ? `, ${pdfText(author.headline)}` : ""} · {date} ·
          Ref {proposal.id.slice(0, 8)}
        </Text>
        <Text style={s.summary}>{pdfText(brief.summary)}</Text>

        <View style={s.section}>
          <Text style={s.h2}>Proposed architecture</Text>
          {layers.map((layer, i) => (
            <View key={layer.id} wrap={false}>
              {i > 0 && <View style={s.arrow} />}
              <View style={s.layer}>
                <Text style={s.layerLabel}>{layer.label}</Text>
                <View style={s.boxes}>
                  {layer.items.map((c) => (
                    <Text key={c.id} style={s.box}>
                      {pdfText(c.label)}
                    </Text>
                  ))}
                </View>
              </View>
            </View>
          ))}
          <Text style={[s.muted, { marginTop: 4 }]}>
            <Text style={s.bold}>Deployment: {brief.deployment}. </Text>
            {pdfText(brief.deployment_reason)}
          </Text>
          {brief.stack.length > 0 && (
            <Text style={{ marginTop: 4 }}>
              <Text style={s.bold}>Suggested stack: </Text>
              {pdfText(brief.stack.join(", "))}
            </Text>
          )}
        </View>

        <View style={s.section} wrap={false}>
          <Text style={s.h2}>Indicative investment</Text>
          <View style={s.priceBox}>
            <View>
              <Text style={s.price}>
                {usd(estimate.low)} – {usd(estimate.high)}
              </Text>
              <Text style={s.muted}>
                about {totalWeeks} weeks · {brief.complexity} complexity
                {estimate.custom
                  ? " · beyond the standard package, custom quote"
                  : ""}
              </Text>
            </View>
          </View>
          <View style={{ marginTop: 6 }}>
            {estimate.factors.map((f) => (
              <View key={f.label} style={s.factor}>
                <Text style={s.muted}>{f.label}</Text>
                <Text>{f.value}</Text>
              </View>
            ))}
          </View>
        </View>

        {roi && (
          <View style={s.section} wrap={false}>
            <Text style={s.h2}>Running cost: own GPU vs cloud API</Text>
            <Text>
              At about {roi.queriesPerMonth.toLocaleString("en-US")} questions a
              month, a cloud LLM API costs about{" "}
              <Text style={s.bold}>{usd(roi.cloudMonthly)}/month</Text>. A
              private GPU server costs about {usd(roi.serverCost)} once plus{" "}
              {usd(roi.onPremUpkeep)}/month.{" "}
              {roi.paybackMonths
                ? `It pays for itself in about ${roi.paybackMonths} months, and your data never leaves your network.`
                : "At this volume the cloud API is cheaper; choose on-prem only for data privacy or compliance."}
            </Text>
            <Text style={[s.muted, { marginTop: 3, fontSize: 8 }]}>
              Assumptions: {roi.assumptions.join("; ")}.
            </Text>
          </View>
        )}

        <View style={s.section}>
          <Text style={s.h2} minPresenceAhead={80}>
            Delivery plan
          </Text>
          {brief.phases.map((p, i) => (
            <View key={p.name} style={s.phase} wrap={false}>
              <Text style={s.bold}>
                {i + 1}. {pdfText(p.name)} · {p.weeks}{" "}
                {p.weeks === 1 ? "week" : "weeks"}
              </Text>
              <Bullets items={p.deliverables} />
            </View>
          ))}
        </View>

        {brief.risks.length > 0 && (
          <View style={s.section} wrap={false}>
            <Text style={s.h2}>Risks and how we handle them</Text>
            <Bullets items={brief.risks} />
          </View>
        )}

        {brief.relevant_work.length > 0 && (
          <View style={s.section} wrap={false}>
            <Text style={s.h2}>Similar work</Text>
            {brief.relevant_work.map((w) => (
              <View key={w.url} style={s.bullet}>
                <Text style={s.dot}>•</Text>
                <Link
                  src={`${siteUrl}${w.url}`}
                  style={{ color: ACCENT, textDecoration: "none" }}
                >
                  {pdfText(w.title)}
                </Link>
              </View>
            ))}
          </View>
        )}

        <View style={s.cta} wrap={false}>
          <Text style={s.bold}>Next step: a 30-minute call</Text>
          <Text>We will confirm scope and answer these questions:</Text>
          <Bullets items={brief.questions_for_call} />
          <Text style={{ marginTop: 4 }}>
            Book at{" "}
            <Link src={`${siteUrl}/architect`}>
              {siteUrl.replace(/^https?:\/\//, "")}/architect
            </Link>
            {author.email ? ` or email ${author.email}` : ""}.
          </Text>
        </View>
      </Page>
    </Document>
  );
}
