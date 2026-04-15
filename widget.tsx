import {
  HStack,
  Spacer,
  Storage,
  Text,
  VStack,
  Widget,
} from "scripting"

const STORAGE_KEY = "vat-special-invoice-deduction-widget-v2"

type InvoiceEntry = {
  rate: string
  totalWithTax: string
}

type VatRow = {
  id: string
  output: InvoiceEntry
  input: InvoiceEntry
}

type VatState = {
  rows: VatRow[]
  updatedAt: number
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function parseMoney(raw: string): number {
  const cleaned = raw.trim().replace(/,/g, "")
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : 0
}

function parseRate(raw: string): number {
  const text = raw.trim().replace(/％/g, "%")

  if (text === "") {
    return 0
  }

  const hasPercent = text.includes("%")
  const cleaned = text.replace(/%/g, "")
  const value = Number(cleaned)

  if (!Number.isFinite(value) || value < 0) {
    return 0
  }

  if (hasPercent) {
    return value / 100
  }

  if (cleaned.includes(".")) {
    return value <= 1 ? value : value / 100
  }

  return value / 100
}

function calcTax(entry: InvoiceEntry): number {
  if (entry.totalWithTax.trim() === "" || entry.rate.trim() === "") {
    return 0
  }

  const totalWithTax = parseMoney(entry.totalWithTax)
  const rate = parseRate(entry.rate)
  const base = round2(totalWithTax / (1 + rate))
  return round2(base * rate)
}

function hasEntryValue(entry: InvoiceEntry): boolean {
  return [entry.rate, entry.totalWithTax].some((item) => item.trim() !== "")
}

function normalizeEntry(value: any): InvoiceEntry {
  return {
    rate: typeof value?.rate === "string" ? value.rate : "",
    totalWithTax: typeof value?.totalWithTax === "string" ? value.totalWithTax : "",
  }
}

function loadState(): VatState {
  const saved = Storage.get<VatState>(STORAGE_KEY)

  if (!saved || !Array.isArray(saved.rows)) {
    return {
      rows: [],
      updatedAt: Date.now(),
    }
  }

  return {
    rows: saved.rows.map((row: any) => ({
      id: typeof row?.id === "string" ? row.id : `${Date.now()}-${Math.random()}`,
      output: normalizeEntry(row?.output),
      input: normalizeEntry(row?.input),
    })),
    updatedAt: typeof saved.updatedAt === "number" ? saved.updatedAt : Date.now(),
  }
}

function computeSummary(rows: VatRow[]) {
  let outputTax = 0
  let inputTax = 0
  let usedRows = 0

  rows.forEach((row) => {
    if (hasEntryValue(row.output) || hasEntryValue(row.input)) {
      usedRows += 1
    }

    outputTax += calcTax(row.output)
    inputTax += calcTax(row.input)
  })

  return {
    outputTax: round2(outputTax),
    inputTax: round2(inputTax),
    payableTax: round2(outputTax - inputTax),
    usedRows,
  }
}

function moneyText(value: number): string {
  return value.toFixed(2)
}

function dateText(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString()
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <HStack>
      <Text>{label}</Text>
      <Spacer />
      <Text>{value}</Text>
    </HStack>
  )
}

function SmallWidget({ summary, updatedAt }: { summary: ReturnType<typeof computeSummary>; updatedAt: number }) {
  return (
    <VStack alignment="leading" spacing={6} padding={12}>
      <Text>增值税抵扣</Text>
      <Text>应交税额</Text>
      <Text>{moneyText(summary.payableTax)}</Text>
      <Text>销项税额 {moneyText(summary.outputTax)}</Text>
      <Text>进项税额 {moneyText(summary.inputTax)}</Text>
      <Text>已填 {summary.usedRows} 行</Text>
      <Text>{dateText(updatedAt)}</Text>
    </VStack>
  )
}

function MediumWidget({ summary, updatedAt }: { summary: ReturnType<typeof computeSummary>; updatedAt: number }) {
  return (
    <VStack alignment="leading" spacing={8} padding={12}>
      <Text>增值税专票抵扣明细</Text>
      <StatRow label="销项税额" value={moneyText(summary.outputTax)} />
      <StatRow label="进项税额" value={moneyText(summary.inputTax)} />
      <StatRow label="应交增值税额" value={moneyText(summary.payableTax)} />
      <StatRow label="已填写行数" value={`${summary.usedRows}`} />
      <Text>更新日期：{dateText(updatedAt)}</Text>
    </VStack>
  )
}

function LargeWidget({ summary, updatedAt }: { summary: ReturnType<typeof computeSummary>; updatedAt: number }) {
  return (
    <VStack alignment="leading" spacing={10} padding={12}>
      <Text>增值税专票抵扣明细表</Text>
      <StatRow label="销项税额合计" value={moneyText(summary.outputTax)} />
      <StatRow label="进项税额合计" value={moneyText(summary.inputTax)} />
      <StatRow label="应交增值税额" value={moneyText(summary.payableTax)} />
      <StatRow label="有效数据行数" value={`${summary.usedRows}`} />
      <Text>最近更新：{dateText(updatedAt)}</Text>
    </VStack>
  )
}

function WidgetView() {
  const state = loadState()
  const summary = computeSummary(state.rows)

  if (Widget.family === "systemSmall") {
    return <SmallWidget summary={summary} updatedAt={state.updatedAt} />
  }

  if (Widget.family === "systemLarge") {
    return <LargeWidget summary={summary} updatedAt={state.updatedAt} />
  }

  return <MediumWidget summary={summary} updatedAt={state.updatedAt} />
}

Widget.present(<WidgetView />, {
  policy: "after",
  date: new Date(Date.now() + 1000 * 60 * 30),
})
