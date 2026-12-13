"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import * as RechartsPrimitive from "recharts"
import type { TooltipValueType } from "recharts"

// Format: { THEME_NAME: CSS_SELECTOR }
const THEMES = { light: "", dark: ".dark" } as const

const INITIAL_DIMENSION = { width: 320, height: 200 } as const
type TooltipNameType = number | string

export type ChartConfig = Record<
  string,
  {
    label?: React.ReactNode
    icon?: React.ComponentType
  } & (
    | { color?: string; theme?: never }
    | { color?: never; theme: Record<keyof typeof THEMES, string> }
  )
>

type ChartContextProps = {
  config: ChartConfig
  /** True after a tap outside the chart, a scroll or Escape: hides a touch tooltip that Recharts would keep open. */
  dismissed: boolean
}

const ChartContext = React.createContext<ChartContextProps | null>(null)

function useChart() {
  const context = React.useContext(ChartContext)

  if (!context) {
    throw new Error("useChart must be used within a <ChartContainer />")
  }

  return context
}

function ChartContainer({
  id,
  className,
  children,
  config,
  initialDimension = INITIAL_DIMENSION,
  ...props
}: React.ComponentProps<"div"> & {
  config: ChartConfig
  children: React.ComponentProps<
    typeof RechartsPrimitive.ResponsiveContainer
  >["children"]
  initialDimension?: {
    width: number
    height: number
  }
}) {
  const uniqueId = React.useId()
  const chartId = `chart-${id ?? uniqueId.replace(/:/g, "")}`
  const frame = React.useRef<HTMLDivElement>(null)
  const [dismissed, setDismissed] = React.useState(false)

  React.useEffect(() => {
    // On touch screens Recharts keeps the last tooltip open after the finger
    // lifts. Close it when the user taps elsewhere, scrolls or presses Escape.
    const outside = (event: PointerEvent) => {
      if (!frame.current?.contains(event.target as Node)) setDismissed(true)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDismissed(true)
    }
    const scrolled = () => setDismissed(true)
    document.addEventListener("pointerdown", outside)
    document.addEventListener("keydown", escape)
    window.addEventListener("scroll", scrolled, { passive: true })
    return () => {
      document.removeEventListener("pointerdown", outside)
      document.removeEventListener("keydown", escape)
      window.removeEventListener("scroll", scrolled)
    }
  }, [])

  const engage = () => setDismissed(false)

  return (
    <ChartContext.Provider value={{ config, dismissed }}>
      <div
        ref={frame}
        onPointerDown={engage}
        onPointerMove={dismissed ? engage : undefined}
        onFocus={engage}
        data-slot="chart"
        data-chart={chartId}
        className={cn(
          "flex aspect-video justify-center text-xs [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/50 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-hidden [&_.recharts-polar-grid_[stroke='#ccc']]:stroke-border [&_.recharts-radial-bar-background-sector]:fill-muted [&_.recharts-rectangle.recharts-tooltip-cursor]:fill-muted [&_.recharts-reference-line_[stroke='#ccc']]:stroke-border [&_.recharts-sector]:outline-hidden [&_.recharts-sector[stroke='#fff']]:stroke-transparent [&_.recharts-surface]:outline-hidden",
          className
        )}
        {...props}
      >
        <ChartStyle id={chartId} config={config} />
        <RechartsPrimitive.ResponsiveContainer
          initialDimension={initialDimension}
        >
          {children}
        </RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  )
}

const ChartStyle = ({ id, config }: { id: string; config: ChartConfig }) => {
  const colorConfig = Object.entries(config).filter(
    ([, config]) => config.theme ?? config.color
  )

  if (!colorConfig.length) {
    return null
  }

  return (
    <style
      dangerouslySetInnerHTML={{
        __html: Object.entries(THEMES)
          .map(
            ([theme, prefix]) => `
${prefix} [data-chart=${id}] {
${colorConfig
  .map(([key, itemConfig]) => {
    const color =
      itemConfig.theme?.[theme as keyof typeof itemConfig.theme] ??
      itemConfig.color
    return color ? `  --color-${key}: ${color};` : null
  })
  .join("\n")}
}
`
          )
          .join("\n"),
      }}
    />
  )
}

/**
 * Recharts tooltip with Nthawi defaults: it stays inside the chart box (so it
 * never leaves a narrow viewport), moves without animation and can be dismissed
 * on touch screens.
 */
function ChartTooltip(
  props: React.ComponentProps<typeof RechartsPrimitive.Tooltip>
) {
  const context = React.useContext(ChartContext)
  return (
    <RechartsPrimitive.Tooltip
      allowEscapeViewBox={{ x: false, y: false }}
      isAnimationActive={false}
      wrapperStyle={{ outline: "none", zIndex: 5 }}
      {...props}
      active={context?.dismissed ? false : props.active}
    />
  )
}

export type ChartTooltipRow = {
  key: string
  label: React.ReactNode
  value: React.ReactNode
  color?: string
  indicator?: "dot" | "line"
}

/** One compact tooltip layout for every chart: value first, label muted, columns aligned. */
function ChartTooltipCard({
  title,
  rows,
  note,
  className,
}: {
  title?: React.ReactNode
  rows: ChartTooltipRow[]
  note?: React.ReactNode
  className?: string
}) {
  return (
    <div
      data-slot="chart-tooltip"
      className={cn(
        "grid w-max max-w-[min(16rem,calc(100vw-2rem))] min-w-36 gap-1.5 rounded-lg border border-border bg-popover px-3 py-2 text-xs leading-snug text-popover-foreground shadow-md",
        className
      )}
    >
      {title ? (
        <div className="font-medium break-words text-foreground">{title}</div>
      ) : null}
      {rows.length > 0 && (
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1">
          {rows.map((row) => (
            <React.Fragment key={row.key}>
              <span
                aria-hidden="true"
                className={cn(
                  "shrink-0",
                  row.indicator === "line"
                    ? "h-0.5 w-3 rounded-full"
                    : "h-2.5 w-2.5 rounded-[2px]",
                  !row.color && "invisible"
                )}
                style={row.color ? { backgroundColor: row.color } : undefined}
              />
              <span className="min-w-0 break-words text-muted-foreground">
                {row.label}
              </span>
              <span className="text-right font-semibold whitespace-nowrap text-foreground tabular-nums">
                {row.value}
              </span>
            </React.Fragment>
          ))}
        </div>
      )}
      {note ? <div className="text-muted-foreground">{note}</div> : null}
    </div>
  )
}

function ChartTooltipContent({
  active,
  payload,
  className,
  indicator = "dot",
  hideLabel = false,
  hideIndicator = false,
  label,
  labelFormatter,
  labelClassName,
  formatter,
  color,
  nameKey,
  labelKey,
  valueFormatter,
}: React.ComponentProps<typeof RechartsPrimitive.Tooltip> &
  React.ComponentProps<"div"> & {
    hideLabel?: boolean
    hideIndicator?: boolean
    indicator?: "line" | "dot" | "dashed"
    nameKey?: string
    labelKey?: string
    /** Formats each value with its unit, for example "7 shifts" or "0h 06m". */
    valueFormatter?: (
      value: TooltipValueType | undefined,
      item: NonNullable<
        RechartsPrimitive.DefaultTooltipContentProps<
          TooltipValueType,
          TooltipNameType
        >["payload"]
      >[number]
    ) => React.ReactNode
  } & Omit<
    RechartsPrimitive.DefaultTooltipContentProps<
      TooltipValueType,
      TooltipNameType
    >,
    "accessibilityLayer"
  >) {
  const { config } = useChart()

  const tooltipLabel = React.useMemo(() => {
    if (hideLabel || !payload?.length) {
      return null
    }

    const [item] = payload
    const key = `${labelKey ?? item?.dataKey ?? item?.name ?? "value"}`
    const itemConfig = getPayloadConfigFromPayload(config, item, key)
    const value =
      !labelKey && typeof label === "string"
        ? (config[label]?.label ?? label)
        : itemConfig?.label

    if (labelFormatter) {
      return (
        <div className={cn("font-medium", labelClassName)}>
          {labelFormatter(value, payload)}
        </div>
      )
    }

    if (!value) {
      return null
    }

    return <div className={cn("font-medium", labelClassName)}>{value}</div>
  }, [
    label,
    labelFormatter,
    payload,
    hideLabel,
    labelClassName,
    config,
    labelKey,
  ])

  if (!active || !payload?.length) {
    return null
  }

  const rows: ChartTooltipRow[] = payload
    .filter((item) => item.type !== "none")
    .map((item, index) => {
      const key = `${nameKey ?? item.name ?? item.dataKey ?? "value"}`
      const itemConfig = getPayloadConfigFromPayload(config, item, key)
      const raw = item.value
      const value =
        formatter && raw !== undefined && item.name
          ? formatter(raw, item.name, item, index, item.payload)
          : valueFormatter
            ? valueFormatter(raw, item)
            : raw == null
              ? "—"
              : typeof raw === "number"
                ? raw.toLocaleString()
                : String(raw)
      return {
        key: `${key}-${index}`,
        label: itemConfig?.label ?? item.name,
        value,
        color: hideIndicator
          ? undefined
          : (color ?? item.payload?.fill ?? item.color),
        indicator: indicator === "dot" ? "dot" : "line",
      }
    })

  return (
    <ChartTooltipCard title={tooltipLabel} rows={rows} className={className} />
  )
}

const ChartLegend = RechartsPrimitive.Legend

function ChartLegendContent({
  className,
  hideIcon = false,
  payload,
  verticalAlign = "bottom",
  nameKey,
}: React.ComponentProps<"div"> & {
  hideIcon?: boolean
  nameKey?: string
} & RechartsPrimitive.DefaultLegendContentProps) {
  const { config } = useChart()

  if (!payload?.length) {
    return null
  }

  return (
    <div
      className={cn(
        "flex items-center justify-center gap-4",
        verticalAlign === "top" ? "pb-3" : "pt-3",
        className
      )}
    >
      {payload
        .filter((item) => item.type !== "none")
        .map((item, index) => {
          const key = `${nameKey ?? item.dataKey ?? "value"}`
          const itemConfig = getPayloadConfigFromPayload(config, item, key)

          return (
            <div
              key={index}
              className={cn(
                "flex items-center gap-1.5 [&>svg]:h-3 [&>svg]:w-3 [&>svg]:text-muted-foreground"
              )}
            >
              {itemConfig?.icon && !hideIcon ? (
                <itemConfig.icon />
              ) : (
                <div
                  className="h-2 w-2 shrink-0 rounded-[2px]"
                  style={{
                    backgroundColor: item.color,
                  }}
                />
              )}
              {itemConfig?.label}
            </div>
          )
        })}
    </div>
  )
}

function getPayloadConfigFromPayload(
  config: ChartConfig,
  payload: unknown,
  key: string
) {
  if (typeof payload !== "object" || payload === null) {
    return undefined
  }

  const payloadPayload =
    "payload" in payload &&
    typeof payload.payload === "object" &&
    payload.payload !== null
      ? payload.payload
      : undefined

  let configLabelKey: string = key

  if (
    key in payload &&
    typeof payload[key as keyof typeof payload] === "string"
  ) {
    configLabelKey = payload[key as keyof typeof payload] as string
  } else if (
    payloadPayload &&
    key in payloadPayload &&
    typeof payloadPayload[key as keyof typeof payloadPayload] === "string"
  ) {
    configLabelKey = payloadPayload[
      key as keyof typeof payloadPayload
    ] as string
  }

  return configLabelKey in config ? config[configLabelKey] : config[key]
}

export {
  ChartContainer,
  ChartTooltip,
  ChartTooltipCard,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
  ChartStyle,
}
