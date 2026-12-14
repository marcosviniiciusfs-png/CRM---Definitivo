import { cn } from "@/lib/utils";
import { COTA_PATH, SCALE_PATH, SYMBOL_PATH } from "./paths";

type BrandLogoProps = {
  /** symbol: só o símbolo. horizontal: símbolo ao lado do nome. stacked: símbolo acima do nome. */
  layout?: "symbol" | "horizontal" | "stacked";
  /** Cor do fundo onde o logo aparece. "auto" acompanha o tema do sistema. */
  background?: "auto" | "light" | "dark";
  className?: string;
};

const LAYOUTS = {
  symbol: { viewBox: "130 240 818.5 597.5", symbol: undefined, name: null },
  horizontal: {
    viewBox: "0 0 2240 370",
    symbol: "translate(-78 -146) scale(.6)",
    name: "translate(445 -316)",
  },
  stacked: {
    viewBox: "0 0 902 678",
    symbol: "translate(60.5 -173) scale(.72)",
    name: "translate(-70.5 311.5) scale(.542)",
  },
} as const;

// O vermelho do logo (#B20000) perde leitura no escuro; lá entra o vermelho claro do tema.
const RED = { auto: "fill-[#B20000] dark:fill-[#E5383F]", light: "fill-[#B20000]", dark: "fill-[#E5383F]" };
const INK = { auto: "fill-[#000508] dark:fill-white", light: "fill-[#000508]", dark: "fill-white" };

export function BrandLogo({ layout = "horizontal", background = "auto", className }: BrandLogoProps) {
  const { viewBox, symbol, name } = LAYOUTS[layout];
  return (
    <svg role="img" aria-label="ScaleCota" viewBox={viewBox} fillRule="evenodd" className={cn("w-auto", className)}>
      <path className={RED[background]} transform={symbol} d={SYMBOL_PATH} />
      {name && (
        <g transform={name}>
          <path className={INK[background]} d={SCALE_PATH} />
          <path className={RED[background]} d={COTA_PATH} />
        </g>
      )}
    </svg>
  );
}
