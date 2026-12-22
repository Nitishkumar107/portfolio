import {
  Document,
  Font,
  Link,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import { formatRange, type ResumeData } from "@/lib/resume";

// react-pdf hyphenates long words by default and splits URLs. A résumé reads better
// with whole words.
Font.registerHyphenationCallback((word) => [word]);

// The built-in PDF fonts only cover WinAnsi characters. Map the common
// exceptions and drop the rest (emoji etc.) so nothing renders as garbage.
const REPLACEMENTS: [RegExp, string][] = [
  [/→/g, "->"],
  [/←/g, "<-"],
  [/₹/g, "INR "],
  [/≈/g, "~"],
  [/≥/g, ">="],
  [/≤/g, "<="],
  [/×/g, "x"],
];
export function pdfText(input?: string | null): string {
  if (!input) return "";
  let s = input;
  for (const [re, to] of REPLACEMENTS) s = s.replace(re, to);
  // keep Latin-1 + common punctuation (– — ‘ ’ “ ” • … · €), drop everything else
  s = s.replace(
    /[^\s\u0020-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g,
    "",
  );
  return s.replace(/[ \t]+/g, " ").trim();
}

const ACCENT = "#5b21b6";
const MUTED = "#555555";

const styles = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingBottom: 40,
    paddingHorizontal: 42,
    fontFamily: "Helvetica",
    fontSize: 9.5,
    lineHeight: 1.4,
    color: "#111111",
  },
  name: { fontSize: 22, fontFamily: "Helvetica-Bold", lineHeight: 1.15 },
  headline: { fontSize: 12, color: ACCENT, marginTop: 4, lineHeight: 1.2 },
  contactRow: { flexDirection: "row", flexWrap: "wrap", marginTop: 6 },
  contact: { fontSize: 8.5, color: MUTED },
  link: { color: MUTED, textDecoration: "none" },
  summary: { marginTop: 10 },
  section: { marginTop: 14 },
  sectionTitle: {
    fontSize: 10.5,
    fontFamily: "Helvetica-Bold",
    color: ACCENT,
    textTransform: "uppercase",
    letterSpacing: 1,
    borderBottomWidth: 0.75,
    borderBottomColor: "#dddddd",
    paddingBottom: 3,
    marginBottom: 6,
  },
  item: { marginBottom: 8 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  itemTitle: { fontFamily: "Helvetica-Bold", fontSize: 10 },
  itemMeta: { fontSize: 8.5, color: MUTED },
  bullet: { flexDirection: "row", marginTop: 2, paddingRight: 6 },
  bulletDot: { width: 10 },
  bulletText: { flex: 1 },
  skillRow: { flexDirection: "row", marginBottom: 3 },
  skillLabel: { width: 110, fontFamily: "Helvetica-Bold" },
  skillItems: { flex: 1 },
  footer: {
    position: "absolute",
    bottom: 16,
    left: 42,
    right: 42,
    fontSize: 7.5,
    color: "#999999",
    textAlign: "center",
  },
});

function Bullet({ children }: { children: string }) {
  return (
    <View style={styles.bullet} wrap={false}>
      <Text style={styles.bulletDot}>•</Text>
      <Text style={styles.bulletText}>{pdfText(children)}</Text>
    </View>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} minPresenceAhead={40}>
        {title}
      </Text>
      {children}
    </View>
  );
}

export function ResumeDocument({
  data,
  siteUrl,
}: {
  data: ResumeData;
  siteUrl: string;
}) {
  return (
    <Document
      title={`${data.name} - Resume`}
      author={data.name}
      subject={data.headline}
      creator={siteUrl}
    >
      <Page size="A4" style={styles.page}>
        {/* Fixed elements go first so react-pdf repeats them on every page */}
        <Text style={styles.footer} fixed>
          {`Always up to date: ${siteUrl.replace(/^https?:\/\//, "")}/resume.pdf`}
        </Text>
        {/* Header */}
        <Text style={styles.name}>{pdfText(data.name)}</Text>
        {data.headline && (
          <Text style={styles.headline}>{pdfText(data.headline)}</Text>
        )}
        {/* One piece per item in a wrapping row: a line can only break between items.
            As one nested <Text>, react-pdf put a stray "-" where it broke the line. */}
        <View style={styles.contactRow}>
          {[
            ...data.contact.map((c) => ({
              key: c,
              text: pdfText(c),
              href: null as string | null,
            })),
            ...data.links.map((href) => ({
              key: href,
              text: href.replace(/^https?:\/\/(www\.)?/, ""),
              href,
            })),
          ].map((item, i, all) => (
            <Text key={item.key} style={styles.contact}>
              {item.href ? (
                <Link src={item.href} style={styles.link}>
                  {item.text}
                </Link>
              ) : (
                item.text
              )}
              {i < all.length - 1 ? "  |  " : ""}
            </Text>
          ))}
        </View>
        {data.summary && (
          <Text style={styles.summary}>{pdfText(data.summary)}</Text>
        )}

        {/* Highlights (profile → Résumé Highlights) */}
        {data.highlights.length > 0 && (
          <Section title="Key Highlights">
            {data.highlights.map((h) => (
              <Bullet key={h}>{h}</Bullet>
            ))}
          </Section>
        )}

        {/* Experience */}
        {data.experiences.length > 0 && (
          <Section title="Experience">
            {data.experiences.map((e) => (
              <View key={e._id} style={styles.item}>
                <View style={styles.row} wrap={false}>
                  <Text style={styles.itemTitle}>
                    {pdfText(
                      [e.position, e.company].filter(Boolean).join(" | "),
                    )}
                  </Text>
                  <Text style={styles.itemMeta}>{formatRange(e)}</Text>
                </View>
                {e.location && (
                  <Text style={styles.itemMeta}>{pdfText(e.location)}</Text>
                )}
                {e.description && e.bullets.length === 0 && (
                  <Text style={{ marginTop: 2 }}>
                    {pdfText(e.description.replace(/\n{2,}/g, "\n"))}
                  </Text>
                )}
                {e.bullets.map((b) => (
                  <Bullet key={b}>{b}</Bullet>
                ))}
              </View>
            ))}
          </Section>
        )}

        {/* Projects */}
        {data.projects.length > 0 && (
          <Section title="Selected Projects">
            {data.projects.map((p) => {
              const results = (p.results ?? [])
                .filter((r) => r.value && r.metric)
                .slice(0, 3)
                .map((r) => `${r.metric}: ${r.value}`)
                .join("  ·  ");
              return (
                <View key={p._id} style={styles.item} wrap={false}>
                  <Text style={styles.itemTitle}>
                    {pdfText(p.title)}
                    {p.company && (
                      <Text
                        style={styles.itemMeta}
                      >{`  (${pdfText(p.company)})`}</Text>
                    )}
                  </Text>
                  {p.tagline && <Text>{pdfText(p.tagline)}</Text>}
                  {results && (
                    <Text style={styles.itemMeta}>{pdfText(results)}</Text>
                  )}
                </View>
              );
            })}
          </Section>
        )}

        {/* Skills */}
        {data.skillGroups.length > 0 && (
          <Section title="Skills">
            {data.skillGroups.map((g) => (
              <View key={g.label} style={styles.skillRow} wrap={false}>
                <Text style={styles.skillLabel}>{g.label}</Text>
                <Text style={styles.skillItems}>
                  {pdfText(g.items.join(", "))}
                </Text>
              </View>
            ))}
          </Section>
        )}

        {/* Education */}
        {data.education.length > 0 && (
          <Section title="Education">
            {data.education.map((ed) => (
              <View
                key={`${ed.institution}-${ed.degree}`}
                style={styles.item}
                wrap={false}
              >
                <View style={styles.row}>
                  <Text style={styles.itemTitle}>
                    {pdfText(
                      [ed.degree, ed.fieldOfStudy].filter(Boolean).join(", "),
                    )}
                  </Text>
                  <Text style={styles.itemMeta}>{formatRange(ed)}</Text>
                </View>
                <Text style={styles.itemMeta}>
                  {pdfText(
                    [ed.institution, ed.grade].filter(Boolean).join(" · "),
                  )}
                </Text>
              </View>
            ))}
          </Section>
        )}

        {/* Certifications */}
        {data.certifications.length > 0 && (
          <Section title="Certifications">
            {data.certifications.map((c) => (
              <Bullet key={`${c.title}-${c.issuer}`}>
                {[c.title, c.issuer, c.issueDate?.slice(0, 4)]
                  .filter(Boolean)
                  .join(" · ")}
              </Bullet>
            ))}
          </Section>
        )}
      </Page>
    </Document>
  );
}
