import {
  Document,
  Link,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import { pdfText } from "@/components/resume/ResumeDocument";
import type { FitMatch } from "@/lib/ai/gateway";

const ACCENT = "#5b21b6";
const MUTED = "#555555";
const STATUS = {
  strong: { label: "Strong", color: "#047857" },
  partial: { label: "Partial", color: "#b45309" },
  gap: { label: "Gap", color: "#b91c1c" },
} as const;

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
    fontSize: 18,
    fontFamily: "Helvetica-Bold",
    lineHeight: 1.2,
    marginTop: 4,
  },
  meta: { fontSize: 8.5, color: MUTED, marginTop: 4 },
  scoreRow: { flexDirection: "row", alignItems: "center", marginTop: 12 },
  score: {
    fontSize: 26,
    fontFamily: "Helvetica-Bold",
    color: ACCENT,
    lineHeight: 1.1,
    marginRight: 12,
  },
  summary: { flex: 1 },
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
    marginTop: 14,
  },
  req: {
    flexDirection: "row",
    paddingVertical: 5,
    borderBottomWidth: 0.5,
    borderBottomColor: "#eee",
  },
  badge: { width: 52, fontSize: 8, fontFamily: "Helvetica-Bold" },
  reqBody: { flex: 1 },
  bold: { fontFamily: "Helvetica-Bold" },
  muted: { color: MUTED },
  link: { color: ACCENT, textDecoration: "none", fontSize: 8.5 },
  footer: {
    position: "absolute",
    bottom: 16,
    left: 42,
    right: 42,
    fontSize: 7.5,
    color: "#999",
  },
});

export function FitReportDocument({
  match,
  company,
  createdAt,
  author,
  siteUrl,
}: {
  match: FitMatch;
  company: string;
  createdAt: string;
  author: { name: string; email?: string };
  siteUrl: string;
}) {
  const date = new Date(createdAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const href = (url: string | null) =>
    url ? (url.startsWith("http") ? url : `${siteUrl}${url}`) : null;
  return (
    <Document title={`Fit report: ${pdfText(match.role)}`} author={author.name}>
      <Page size="A4" style={s.page}>
        <Text style={s.footer} fixed>
          {`Generated from ${pdfText(author.name)}'s verified portfolio by a local AI on ${date}. Every claim links to its evidence; gaps are stated plainly.`}
        </Text>
        <Text style={s.kicker}>
          Role fit report{company ? ` · ${pdfText(company)}` : ""}
        </Text>
        <Text style={s.title}>
          {pdfText(author.name)} for {pdfText(match.role || "this role")}
        </Text>
        <Text style={s.meta}>
          {date}
          {author.email ? ` · ${author.email}` : ""} ·{" "}
          {siteUrl.replace(/^https?:\/\//, "")}
        </Text>
        <View style={s.scoreRow}>
          <Text style={s.score}>{match.score}%</Text>
          <Text style={s.summary}>{pdfText(match.summary)}</Text>
        </View>

        <Text style={s.h2}>Requirement by requirement</Text>
        {match.requirements.map((r) => (
          <View key={r.requirement} style={s.req} wrap={false}>
            <Text style={[s.badge, { color: STATUS[r.status].color }]}>
              {STATUS[r.status].label}
            </Text>
            <View style={s.reqBody}>
              <Text style={s.bold}>{pdfText(r.requirement)}</Text>
              <Text style={s.muted}>{pdfText(r.note)}</Text>
              {r.evidence.map((e) => {
                const url = href(e.url);
                return url ? (
                  <Link key={e.title} src={url} style={s.link}>
                    {`Evidence: ${pdfText(e.title)}`}
                  </Link>
                ) : (
                  <Text key={e.title} style={[s.muted, { fontSize: 8.5 }]}>
                    {`Evidence: ${pdfText(e.title)}`}
                  </Text>
                );
              })}
            </View>
          </View>
        ))}

        {match.projects.length > 0 && (
          <View wrap={false}>
            <Text style={s.h2}>Most relevant projects</Text>
            {match.projects.map((p) => (
              <Link
                key={p.url}
                src={`${siteUrl}${p.url}`}
                style={[s.link, { fontSize: 9.5, marginBottom: 2 }]}
              >
                {pdfText(p.title)}
              </Link>
            ))}
          </View>
        )}
        <Text style={[s.muted, { marginTop: 14 }]}>
          Full resume: {siteUrl.replace(/^https?:\/\//, "")}/resume.pdf
        </Text>
      </Page>
    </Document>
  );
}
