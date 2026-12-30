import { Document, Font, Image, Page, Path, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import type { PdfTable, StatementDoc } from "./statement";
import type { Settings } from "@/lib/domain/types";

let ready = false;
export function registerFonts(base: string) {
  if (ready) return;
  ready = true;
  Font.register({ family: "Plex", fonts: [{ src: `${base}/fonts/IBMPlexSans-Regular.ttf` }, { src: `${base}/fonts/IBMPlexSans-SemiBold.ttf`, fontWeight: 600 }] });
  Font.register({ family: "Marcellus", src: `${base}/fonts/Marcellus-Regular.ttf` });
  Font.registerHyphenationCallback((w) => [w]);
}
const INK = "#242424", GOLD = "#8A6A2B", LINE = "#CDBF9C", WASH = "#FAF6EC", MUTED = "#625D53";
const s = StyleSheet.create({
  page: { fontFamily: "Plex", fontSize: 8.5, color: INK, paddingTop: 30, paddingBottom: 54, paddingHorizontal: 32, lineHeight: 1.35 },
  frame: { position: "absolute", top: 16, left: 16, right: 16, bottom: 16, borderWidth: 0.8, borderColor: LINE },
  blessing: { textAlign: "center", fontSize: 9, letterSpacing: 2, color: GOLD, fontWeight: 600 },
  shop: { textAlign: "center", fontFamily: "Marcellus", fontSize: 23, letterSpacing: 2.5, textTransform: "uppercase", lineHeight: 1.2 },
  center: { textAlign: "center", color: MUTED },
  rule: { borderTopWidth: 1.2, borderBottomWidth: 0.5, borderColor: GOLD, height: 3, marginTop: 7, marginBottom: 8 },
  h: { fontWeight: 600, fontSize: 9.5, marginBottom: 3 },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: LINE },
  cell: { paddingVertical: 3, paddingHorizontal: 4 },
  bold: { fontWeight: 600 },
  footer: { position: "absolute", top: 806, width: 260, fontSize: 7.5, color: MUTED, lineHeight: 1 },
});

function Header({ settings, title }: { settings: Settings; title: string }) {
  return (
    <View>
      {!!settings.blessing && <Text style={s.blessing}>{settings.blessing}</Text>}
      <View style={{ alignItems: "center", marginTop: 3, marginBottom: 1 }}>
        {settings.logo ? <Image src={settings.logo} style={{ height: 26, objectFit: "contain" }} /> : (
          <Svg viewBox="0 0 32 32" style={{ width: 20, height: 20 }}><Path d="M9.5 7h13l5.5 7.2L16 27 4 14.2zM4 14.2h24M11.5 14.2L16 27l4.5 -12.8M9.5 7l2 7.2L16 7l4.5 7.2l2 -7.2" fill="none" stroke={GOLD} strokeWidth={1.2} /></Svg>)}
      </View>
      <Text style={s.shop}>{settings.shopName}</Text>
      <Text style={s.center}>{[settings.address, settings.phone && `Mob. ${settings.phone}`, settings.gstin && `GSTIN ${settings.gstin}`].filter(Boolean).join("   |   ")}</Text>
      <View style={s.rule} />
      <Text style={{ textAlign: "center", fontWeight: 600, fontSize: 10.5, marginBottom: 7 }}>{title}</Text>
    </View>
  );
}
function Table({ t }: { t: PdfTable }) {
  const total = t.columns.reduce((a, c) => a + c.width, 0);
  const row = (cells: string[], bold?: boolean) => cells.map((c, i) => <Text key={i} style={[s.cell, { width: `${(t.columns[i].width / total) * 100}%`, textAlign: t.columns[i].right ? "right" : "left" }, bold ? s.bold : {}]}>{c}</Text>);
  return (
    <View style={{ marginBottom: 9 }}>
      {!!t.title && <Text style={s.h} minPresenceAhead={40}>{t.title}</Text>}
      <View style={{ borderWidth: 0.8, borderColor: LINE, borderBottomWidth: 0.3 }}>
        <View style={[s.tr, { backgroundColor: WASH }]} wrap={false}>{row(t.columns.map((c) => c.label), true)}</View>
        {t.rows.map((r, i) => <View key={i} style={s.tr} wrap={false}>{row(r)}</View>)}
        {!t.rows.length && <Text style={[s.cell, { color: MUTED }]}>{t.empty ?? "No entries"}</Text>}
        {t.total && <View style={[s.tr, { backgroundColor: WASH }]} wrap={false}>{row(t.total, true)}</View>}
      </View>
      {t.note && t.rows.length > 0 && <Text style={{ fontSize: 7.2, color: MUTED, marginTop: 2 }}>{t.note}</Text>}
    </View>
  );
}
const Footer = ({ left, wide }: { left: string; wide?: boolean }) => (
  <>
    <Text style={[s.footer, { left: 32, ...(wide ? { top: 559 } : {}) }]} fixed>{left}</Text>
    <Text style={[s.footer, { right: 32, textAlign: "right", ...(wide ? { top: 559 } : {}) }]} fixed render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
  </>
);

function Statement({ d, title, partyLabel, signature }: { d: StatementDoc; title: string; partyLabel: string; signature: string }) {
  const meta = (l: string, v: string) => <Text><Text style={{ color: MUTED }}>{l}  </Text><Text style={s.bold}>{v}</Text></Text>;
  return (
    <Document title={`${title} ${d.number} - ${d.party.name}`} author={d.settings.shopName}>
      <Page size="A4" style={s.page}>
        <View style={s.frame} fixed />
        <Header settings={d.settings} title={title} />
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 10 }}>
          <View style={{ width: "58%" }}>
            <Text style={{ color: MUTED }}>{partyLabel}</Text>
            <Text style={{ fontFamily: "Marcellus", fontSize: 14, lineHeight: 1.25 }}>{d.party.name}</Text>
            <Text>{[d.party.code, d.party.extra, d.party.mobile].filter(Boolean).join("  ·  ")}</Text>
            {!!d.party.address && <Text>{d.party.address}</Text>}
          </View>
          <View style={{ alignItems: "flex-end" }}>{meta("Bill no.", d.number)}{meta("Bill date", d.date)}{meta("Period", d.period)}</View>
        </View>
        {d.tables.map((t) => <Table key={t.title} t={t} />)}
        <View wrap={false}>
          <View style={{ flexDirection: "row", gap: 12 }}>
            {d.summary.map((b) => (
              <View key={b.title} style={{ flex: 1, borderWidth: 1, borderColor: GOLD }}>
                <Text style={[s.bold, { backgroundColor: WASH, padding: 5, fontSize: 9.5 }]}>{b.title}</Text>
                {b.lines.map((l, i) => <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 5, paddingVertical: 2.2, borderTopWidth: l.strong ? 0.6 : 0, borderColor: LINE }}><Text style={l.strong ? s.bold : {}}>{l.label}</Text><Text style={l.strong ? s.bold : {}}>{l.value}</Text></View>)}
                <Text style={{ padding: 5, borderTopWidth: 0.6, borderColor: LINE, color: GOLD, fontWeight: 600 }}>{b.footer}</Text>
              </View>
            ))}
          </View>
          {d.notes.map((n) => <Text key={n} style={{ fontSize: 7.5, color: MUTED, marginTop: 5 }}>{n}</Text>)}
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 28 }}>
            <Text style={{ borderTopWidth: 0.6, borderColor: INK, paddingTop: 3, width: 150, textAlign: "center" }}>{signature}</Text>
            <Text style={{ borderTopWidth: 0.6, borderColor: INK, paddingTop: 3, width: 150, textAlign: "center" }}>For {d.settings.shopName}</Text>
          </View>
        </View>
        <Footer left={`${d.number}${d.sample ? "  ·  SAMPLE DATA, NOT A REAL ACCOUNT" : ""}`} />
      </Page>
    </Document>
  );
}
export const CustomerStatement = ({ d }: { d: StatementDoc }) => <Statement d={d} title="CUSTOMER STATEMENT" partyLabel="Account of" signature="Customer signature" />;
export const KarigarStatement = ({ d }: { d: StatementDoc }) => <Statement d={d} title="KARIGAR STATEMENT" partyLabel="Karigar" signature="Karigar signature" />;

export function ReportDocument({ settings, title, subtitle, table, sample }: { settings: Settings; title: string; subtitle: string; table: PdfTable; sample: boolean }) {
  const wide = table.columns.length > 6;
  return (
    <Document title={title} author={settings.shopName}>
      <Page size="A4" orientation={wide ? "landscape" : "portrait"} style={s.page}>
        <View style={s.frame} fixed /><Header settings={settings} title={title} />
        <Text style={[s.center, { marginBottom: 8 }]}>{subtitle}</Text>
        <Table t={table} /><Footer wide={wide} left={sample ? "INCLUDES SAMPLE DATA" : title} />
      </Page>
    </Document>
  );
}
