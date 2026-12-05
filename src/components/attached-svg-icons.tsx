import { forwardRef, type SVGProps } from "react";
import sprite from "@/assets/snapsolve-lovable-icons.svg.asset.json";
import { cn } from "@/lib/utils";

type SvgSymbol =
  | "archive1-svg-1"
  | "archive1-svg-2"
  | "archive1-svg-3"
  | "archive1-svg-4"
  | "archive1-svg-5"
  | "archive1-svg-6"
  | "archive1-svg-7"
  | "archive1-svg-8"
  | "archive1-svg-10"
  | "archive1-svg-13"
  | "archive1-svg-14"
  | "archive1-svg-15"
  | "archive1-svg-16"
  | "archive1-svg-20"
  | "archive1-svg-25"
  | "archive1-svg-34"
  | "archive1-svg-53"
  | "archive1-svg-61"
  | "archive1-svg-62"
  | "archive1-svg-64"
  | "archive1-svg-69"
  | "archive1-svg-70"
  | "archive1-svg-73"
  | "archive1-svg-75"
  | "archive1-svg-76"
  | "archive1-svg-77"
  | "archive1-svg-78"
  | "archive1-svg-80"
  | "archive1-svg-83"
  | "archive1-svg-84"
  | "archive1-svg-85"
  | "archive1-svg-87"
  | "archive1-svg-91"
  | "archive1-svg-92"
  | "archive1-svg-90"
  | "archive2-svg-1"
  | "archive2-svg-2"
  | "archive2-svg-4"
  | "archive2-svg-5"
  | "archive2-svg-7"
  | "archive2-svg-15"
  | "archive2-svg-17"
  | "archive2-svg-18"
  | "archive2-svg-22"
  | "archive2-svg-24"
  | "archive2-svg-28"
  | "archive2-svg-36"
  | "archive2-svg-41"
  | "archive2-svg-43"
  | "archive2-svg-44"
  | "archive2-svg-46"
  | "archive2-svg-48"
  | "archive2-svg-52";

type AttachedSvgProps = SVGProps<SVGSVGElement> & { size?: number | string };

function makeIcon(symbol: SvgSymbol, displayName: string) {
  const Icon = forwardRef<SVGSVGElement, AttachedSvgProps>(function AttachedSvgIcon(
    { className, size = 24, width, height, ...props },
    ref,
  ) {
    return (
      <svg
        ref={ref}
        viewBox="0 0 24 24"
        width={width ?? size}
        height={height ?? size}
        className={cn("shrink-0", className)}
        data-attached-svg={symbol}
        aria-hidden="true"
        focusable="false"
        {...props}
      >
        <use href={`${sprite.url}#${symbol}`} />
      </svg>
    );
  });
  Icon.displayName = displayName;
  return Icon;
}

export const MoreHorizontal = makeIcon("archive1-svg-1", "MoreHorizontal");
export const Search = makeIcon("archive1-svg-2", "Search");
export const Menu = makeIcon("archive1-svg-3", "Menu");
export const Plus = makeIcon("archive1-svg-4", "Plus");
export const Home = makeIcon("archive1-svg-5", "Home");
export const Grid = makeIcon("archive1-svg-6", "Grid");
export const MessageSquare = makeIcon("archive1-svg-7", "MessageSquare");
export const X = makeIcon("archive1-svg-8", "X");
export const ChevronRight = makeIcon("archive1-svg-10", "ChevronRight");
export const ArrowRight = makeIcon("archive1-svg-10", "ArrowRight");
export const RotateCcw = makeIcon("archive1-svg-13", "RotateCcw");
export const ThumbsUp = makeIcon("archive1-svg-14", "ThumbsUp");
export const ThumbsDown = makeIcon("archive1-svg-15", "ThumbsDown");
export const Copy = makeIcon("archive1-svg-16", "Copy");
export const RefreshCw = makeIcon("archive1-svg-20", "RefreshCw");
export const MessageSquarePlus = makeIcon("archive1-svg-25", "MessageSquarePlus");
export const PencilLine = makeIcon("archive1-svg-34", "PencilLine");
export const FileSearch = makeIcon("archive1-svg-53", "FileSearch");
export const ChevronDown = makeIcon("archive1-svg-61", "ChevronDown");
export const Mic = makeIcon("archive1-svg-62", "Mic");
export const AudioLines = makeIcon("archive1-svg-62", "AudioLines");
export const ChevronLeft = makeIcon("archive1-svg-64", "ChevronLeft");
export const ArrowLeft = makeIcon("archive1-svg-64", "ArrowLeft");
export const Share2 = makeIcon("archive1-svg-69", "Share2");
export const Upload = makeIcon("archive1-svg-70", "Upload");
export const FileText = makeIcon("archive1-svg-73", "FileText");
export const Database = makeIcon("archive1-svg-75", "Database");
export const Users = makeIcon("archive1-svg-76", "Users");
export const CreditCard = makeIcon("archive1-svg-77", "CreditCard");
export const KeyRound = makeIcon("archive1-svg-78", "KeyRound");
export const AlertTriangle = makeIcon("archive1-svg-80", "AlertTriangle");
export const TriangleAlert = makeIcon("archive1-svg-80", "TriangleAlert");
export const Globe = makeIcon("archive1-svg-83", "Globe");
export const Network = makeIcon("archive1-svg-84", "Network");
export const Shield = makeIcon("archive1-svg-85", "Shield");
export const Settings = makeIcon("archive1-svg-87", "Settings");
export const ArrowDownIcon = makeIcon("archive1-svg-90", "ArrowDownIcon");
export const Code = makeIcon("archive1-svg-91", "Code");
export const History = makeIcon("archive1-svg-92", "History");
export const BookOpen = makeIcon("archive2-svg-24", "BookOpen");
export const BookOpenText = makeIcon("archive2-svg-24", "BookOpenText");
export const Heart = makeIcon("archive2-svg-2", "Heart");
export const Sparkles = makeIcon("archive2-svg-15", "Sparkles");
export const ChevronDownIcon = makeIcon("archive2-svg-4", "ChevronDownIcon");
export const UserRound = makeIcon("archive2-svg-17", "UserRound");
export const Bell = makeIcon("archive2-svg-28", "Bell");
export const Lock = makeIcon("archive2-svg-36", "Lock");
export const ChevronLeftIcon = makeIcon("archive1-svg-64", "ChevronLeftIcon");
export const ChevronRightIcon = makeIcon("archive1-svg-10", "ChevronRightIcon");
export const FileDown = makeIcon("archive2-svg-44", "FileDown");
export const Download = makeIcon("archive2-svg-44", "Download");
export const DownloadIcon = makeIcon("archive2-svg-44", "DownloadIcon");
export const ChevronDownFilled = makeIcon("archive2-svg-4", "ChevronDownFilled");
export const ArrowDown = makeIcon("archive1-svg-90", "ArrowDown");