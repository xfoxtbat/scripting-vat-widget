import {
  Button,
  Divider,
  Grid,
  GridRow,
  List,
  Navigation,
  NavigationStack,
  Script,
  Section,
  Storage,
  Text,
  TextField,
  VStack,
  Widget,
  useState,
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

function emptyEntry(): InvoiceEntry {
  return {
    rate: "",
    totalWithTax: "",
  }
}

function normalizeEntry(value: any): InvoiceEntry {
  return {
    rate: typeof value?.rate === "string" ? value.rate : "",
    totalWithTax: typeof value?.totalWithTax === "string" ? value.totalWithTax : "",
  }
}

function newRow(): VatRow {
  return {
    id: `${Date.now()}-${Math.random()}`,
    output: emptyEntry(),
    input: emptyEntry(),
  }
}

function defaultState(): VatState {
  return {
    rows: [newRow()],
    updatedAt: Date.now(),
  }
}

function loadState(): VatState {
  try {
    const saved = Storage.get<VatState>(STORAGE_KEY)

    if (!saved || !Array.isArray(saved.rows) || saved.rows.length === 0) {
      return defaultState()
    }

    return {
      rows: saved.rows.map((row: any) => ({
        id: typeof row?.id === "string" ? row.id : `${Date.now()}-${Math.random()}`,
        output: normalizeEntry(row?.output),
        input: normalizeEntry(row?.input),
      })),
      updatedAt: typeof saved.updatedAt === "number" ? saved.updatedAt : Date.now(),
    }
  } catch {
    return defaultState()
  }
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

function calc(entry: InvoiceEntry): { base: number | null; tax: number | null } {
  if (entry.totalWithTax.trim() === "" || entry.rate.trim() === "") {
    return {
      base: null,
      tax: null,
    }
  }

  const totalWithTax = parseMoney(entry.totalWithTax)
  const rate = parseRate(entry.rate)
  const base = round2(totalWithTax / (1 + rate))
  const tax = round2(base * rate)

  return {
    base,
    tax,
  }
}

function hasEntryValue(entry: InvoiceEntry): boolean {
  return [entry.rate, entry.totalWithTax].some((item) => item.trim() !== "")
}

function computeSummary(rows: VatRow[]) {
  let outputBase = 0
  let outputTax = 0
  let inputBase = 0
  let inputTax = 0
  let usedRows = 0

  rows.forEach((row) => {
    if (hasEntryValue(row.output) || hasEntryValue(row.input)) {
      usedRows += 1
    }

    const output = calc(row.output)
    const input = calc(row.input)

    outputBase += output.base ?? 0
    outputTax += output.tax ?? 0
    inputBase += input.base ?? 0
    inputTax += input.tax ?? 0
  })

  return {
    outputBase: round2(outputBase),
    outputTax: round2(outputTax),
    inputBase: round2(inputBase),
    inputTax: round2(inputTax),
    payableTax: round2(outputTax - inputTax),
    usedRows,
  }
}

function moneyText(value: number | null): string {
  if (value == null) {
    return "—"
  }

  return value.toFixed(2)
}

function timeText(timestamp: number): string {
  return new Date(timestamp).toLocaleString()
}

function saveState(data: VatState): VatState {
  const next = {
    rows: data.rows,
    updatedAt: Date.now(),
  }

  Storage.set(STORAGE_KEY, next)
  Widget.reloadAll()
  return next
}

function CompactInput({
  value,
  onChanged,
  prompt,
}: {
  value: string
  onChanged: (value: string) => void
  prompt: string
}) {
  return (
    <TextField
      label={<Text></Text>}
      value={value}
      onChanged={onChanged}
      prompt={prompt}
    />
  )
}

function RowEditor({
  row,
  index,
  onChange,
  onRemove,
}: {
  row: VatRow
  index: number
  onChange: (side: "output" | "input", key: keyof InvoiceEntry, value: string) => void
  onRemove: () => void
}) {
  const output = calc(row.output)
  const input = calc(row.input)

  return (
    <Section header={<Text>第 {index + 1} 行</Text>}>
      <Grid alignment="leading" horizontalSpacing={12} verticalSpacing={10}>
        <GridRow>
          <Text></Text>
          <Text>销项</Text>
          <Text>进项</Text>
        </GridRow>

        <Divider />

        <GridRow alignment="top">
          <Text>价税合计</Text>
          <CompactInput
            value={row.output.totalWithTax}
            onChanged={(value) => onChange("output", "totalWithTax", value)}
            prompt="1130.00"
          />
          <CompactInput
            value={row.input.totalWithTax}
            onChanged={(value) => onChange("input", "totalWithTax", value)}
            prompt="1130.00"
          />
        </GridRow>

        <GridRow alignment="top">
          <Text>税率</Text>
          <CompactInput
            value={row.output.rate}
            onChanged={(value) => onChange("output", "rate", value)}
            prompt="13"
          />
          <CompactInput
            value={row.input.rate}
            onChanged={(value) => onChange("input", "rate", value)}
            prompt="13"
          />
        </GridRow>

        <Divider />

        <GridRow>
          <Text>金额</Text>
          <Text>{moneyText(output.base)}</Text>
          <Text>{moneyText(input.base)}</Text>
        </GridRow>

        <GridRow>
          <Text>税额</Text>
          <Text>{moneyText(output.tax)}</Text>
          <Text>{moneyText(input.tax)}</Text>
        </GridRow>
      </Grid>

      <Button title="删除这一行" role="destructive" action={onRemove} />
    </Section>
  )
}

function MainView() {
  const [state, setState] = useState<VatState>(loadState())
  const [status, setStatus] = useState("已加载本地数据")
  const summary = computeSummary(state.rows)

  function updateEntry(rowId: string, side: "output" | "input", key: keyof InvoiceEntry, value: string) {
    setState((current) => ({
      ...current,
      rows: current.rows.map((row) => {
        if (row.id !== rowId) {
          return row
        }

        return {
          ...row,
          [side]: {
            ...row[side],
            [key]: value,
          },
        }
      }),
    }))
  }

  function addRow() {
    setState((current) => ({
      ...current,
      rows: [...current.rows, newRow()],
    }))
    setStatus("已新增一行，记得保存并刷新小组件")
  }

  function removeRow(rowId: string) {
    setState((current) => {
      const rows = current.rows.filter((row) => row.id !== rowId)
      return {
        ...current,
        rows: rows.length > 0 ? rows : [newRow()],
      }
    })
    setStatus("已删除这一行")
  }

  function handleSave() {
    const next = saveState(state)
    setState(next)
    setStatus("已保存，并已请求刷新小组件")
  }

  function handleReset() {
    const next = saveState(defaultState())
    setState(next)
    setStatus("已重置为空模板")
  }

  function handleReload() {
    setState(loadState())
    setStatus("已从本地缓存重新载入")
  }

  return (
    <NavigationStack>
      <List
        navigationTitle="增值税专票抵扣明细"
        navigationBarTitleDisplayMode="inline"
      >
        <Section header={<Text>说明</Text>}>
          <Text>布局已改成更紧凑的销项 / 进项双列表格。</Text>
          <Text>录入顺序：先填价税合计，再填税率。</Text>
          <Text>税率支持：1=1%，13=13%，也兼容 13% 和 0.13。</Text>
          <Text>金额 = 价税合计 ÷ (1 + 税率)，税额 = 金额 × 税率。</Text>
        </Section>

        <Section header={<Text>汇总</Text>}>
          <Text>已填写行数：{summary.usedRows}</Text>
          <Text>销项金额合计：{moneyText(summary.outputBase)}</Text>
          <Text>销项税额合计：{moneyText(summary.outputTax)}</Text>
          <Text>进项金额合计：{moneyText(summary.inputBase)}</Text>
          <Text>进项税额合计：{moneyText(summary.inputTax)}</Text>
          <Text>应交增值税额：{moneyText(summary.payableTax)}</Text>
          <Text>上次保存：{timeText(state.updatedAt)}</Text>
        </Section>

        <Section header={<Text>操作</Text>}>
          <Button title="新增一行" action={addRow} />
          <Button title="保存并刷新小组件" action={handleSave} />
          <Button title="重新载入" action={handleReload} />
          <Button title="重置模板" role="destructive" action={handleReset} />
          <Text>{status}</Text>
        </Section>

        {state.rows.map((row, index) => (
          <RowEditor
            key={row.id}
            row={row}
            index={index}
            onChange={(side, key, value) => updateEntry(row.id, side, key, value)}
            onRemove={() => removeRow(row.id)}
          />
        ))}
      </List>
    </NavigationStack>
  )
}

async function run() {
  await Navigation.present({
    element: <MainView />,
  })

  Script.exit()
}

run()
