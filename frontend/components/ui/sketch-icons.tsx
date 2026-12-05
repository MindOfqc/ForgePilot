import { forwardRef, type ReactNode } from "react";
import * as Icons from "lucide-react";
import type { LucideIcon, LucideProps } from "lucide-react";

// The same ink and paper palette is used across navigation and compact controls.
const palettes = {
  leaf: ["#d7edc5", "#4d8060", "#f1bd68"],
  sky: ["#d6e9f2", "#547a91", "#ed9e83"],
  peach: ["#f8ddd0", "#a96050", "#e5bd63"],
  sun: ["#fae8b9", "#9b7141", "#81aa83"],
  lilac: ["#e8dcf2", "#806c96", "#efb27f"],
} as const;
type Palette = keyof typeof palettes;

const colors: Record<string, Palette> = {
  LayoutGrid: "sun", BookOpen: "peach", Database: "lilac", FolderGit2: "sun",
  ClipboardList: "sky", Workflow: "leaf", FileText: "peach", Network: "lilac",
  ChartNoAxesCombined: "sky", MessagesSquare: "peach", MessageCircle: "peach",
  MessageSquare: "peach", ShieldCheck: "leaf", Crown: "sun", AlertTriangle: "peach",
  ShieldAlert: "peach", XCircle: "peach", CheckCircle2: "leaf", Folder: "sun",
  GitPullRequest: "lilac", GitBranch: "lilac", Gauge: "sky", Send: "sky",
  Search: "sky", SearchCheck: "leaf", FileSearch: "sky", Trash2: "peach",
  Plus: "leaf", Upload: "sky", Sparkles: "sun", Clock3: "sun", LoaderCircle: "sky",
  ThumbsUp: "leaf", ThumbsDown: "peach", Wrench: "lilac", TestTube2: "lilac",
  Users: "peach", UserRound: "sky", LogIn: "leaf", MapPin: "sun",
};

// Larger navigation marks use individually drawn, imperfect shapes.
function drawing(name: string, ink: string, accent: string): ReactNode | null {
  const common = { stroke: ink, strokeWidth: 1.45, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (name) {
    case "LayoutGrid": return <g {...common}><path fill="#fff8e9" d="M4.5 5.2l6-.4-.3 6-5.8.2zM13.2 4.5l6.2.5-.4 6-6 .1zM4.4 13.1l5.8.3.2 6-6-.4z"/><path fill={accent} d="M13.1 13.4l6-.3.4 6.1-6.4-.2z"/></g>;
    case "BookOpen": return <g {...common}><path fill="#fff9ec" d="M3.8 5.8c3-1 5.6-.5 8.2 1.2 2.4-1.7 5.5-2.1 8.2-1.2v12.1c-3-.7-5.8-.2-8.2 1.4-2.7-1.6-5.3-2.1-8.2-1.4z"/><path d="M12 7v12M6.2 9.2l3.2.5M14.7 9.7l3-.7" fill="none"/><path d="M16 4.8l2-1" stroke={accent}/></g>;
    case "Database": return <g {...common}><path fill="#fff8ed" d="M5.1 6.6c0-2.2 13.8-2.2 13.8 0v10.5c0 2.4-13.8 2.4-13.8 0z"/><path fill={accent} fillOpacity=".55" d="M5.1 6.6c0-2.2 13.8-2.2 13.8 0s-13.8 2.4-13.8 0z"/><path fill="none" d="M5.3 10.8c1.2 2.1 12.2 2.1 13.4 0M5.3 14.4c1.2 2.1 12.2 2.1 13.4 0"/></g>;
    case "FolderGit2": return <g {...common}><path fill="#ffe6a2" d="M3.6 7.1l6-.2 1.4 1.6 9.4-.2-.8 9.6-15.4.4z"/><path fill="none" d="M9 11.2v4.5m0-2.2h4.3l1.3-1.5"/><circle fill="#fff" cx="9" cy="10.8" r="1"/><circle fill={accent} cx="14.9" cy="11.5" r="1"/></g>;
    case "ClipboardList": return <g {...common}><path fill="#fff8ec" d="M6 4.8l12-.4.2 15-12.3.2z"/><path fill={accent} d="M9 3.8h6v2.3H9z"/><path d="M8.7 9.2h.1m2 0h4.6m-6.7 3h.1m2 0h4.8m-6.9 3h.1m2 0h3.7" fill="none"/></g>;
    case "Workflow": return <g {...common}><path fill="none" d="M7 7.2h4v4.5h5M11 11.7v4.8h2.5"/><path fill="#fff8ec" d="M4.2 4.4h5.3v5H4.2zM14.8 9.2h5.2v5h-5.2z"/><path fill={accent} d="M13.6 15h5.2v5h-5.2z"/></g>;
    case "FileText": return <g {...common}><path fill="#fff8ec" d="M6 3.8l8.1.2 4 4.2-.2 11.7-12-.4z"/><path fill={accent} d="M14.1 4v4.2h4z"/><path fill="none" d="M8.7 11h6.4m-6.4 3h6.4m-6.4 3h4.1"/></g>;
    case "Network": return <g {...common}><path fill="none" d="M7 8.1l5.1 7.6 5-8M7 8.1h10.1"/><circle fill="#fff8ec" cx="6.6" cy="7.3" r="2.4"/><circle fill={accent} cx="17.3" cy="7.1" r="2.4"/><circle fill="#fff8ec" cx="12" cy="17.1" r="2.4"/></g>;
    case "ChartNoAxesCombined": return <g {...common}><path fill="none" d="M4.2 4.7l.1 14.1 15.4.3M7 15.2l3.2-4 3.1 1.9 4.4-6"/><circle cx="7" cy="15.2" r="1.3" fill={accent}/><circle cx="13.3" cy="13.1" r="1.2" fill="#fff8ec"/><circle cx="17.7" cy="7.1" r="1.3" fill={accent}/></g>;
    case "MessagesSquare": return <g {...common}><path fill="#fff8ec" d="M3.6 5.5c.2-1.6 1-2 2.6-2l9.2.2c1.6 0 2.2.7 2.2 2.2v5.9c0 1.4-.8 2-2.4 2l-5.6-.1-3.6 2 .4-2c-1.8-.1-2.8-.5-2.8-2.1z"/><path fill={accent} fillOpacity=".6" d="M17.5 8h1.1c1.3 0 1.8.7 1.8 2v5.1c0 1.3-.5 2-1.8 2.1l.2 2-3-2-4.3.1c-1.1 0-1.7-.4-1.8-1.2"/><path fill="none" d="M6.5 8.3h7.6M6.6 10.6h5.1"/></g>;
    case "ShieldCheck": return <g {...common}><path fill="#fff8ec" d="M12 3.3l7 2.5-.5 5.8c-.3 3.8-3.1 6.5-6.5 8.5-3.4-2-6.2-4.7-6.5-8.5L5 5.8z"/><path fill="none" stroke={accent} strokeWidth="2" d="M8.5 11.4l2.2 2.3 4.8-5"/></g>;
    default: return null;
  }
}

function sketch(name: string, Base: LucideIcon): LucideIcon {
  const Icon = forwardRef<SVGSVGElement, LucideProps>(function SketchIcon({ size = 24, color, strokeWidth = 2, absoluteStrokeWidth, children, ...props }, ref) {
    const [paper, ink, accent] = palettes[colors[name] || "leaf"];
    const illustration = drawing(name, ink, accent);
    return <svg ref={ref} width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
      <path d="M3.1 8.1C3.5 4.6 6.3 2.8 10.3 3.3c3-.9 6.2-.1 8.2 2.1 2.5 1.8 3 5.3 2 8.1.4 3.5-2.1 6.2-5.5 6.7-3.3 1.3-7 .3-9.2-1.5-2.8-1.9-3.5-5.1-2.7-7.8z" fill={paper} />
      <path d="M4.2 7.6c.7-2.6 3.2-4 5.8-3.9M19.7 14.1c-.3 2.9-2.1 4.8-4.2 5.4" stroke={accent} strokeWidth=".65" strokeLinecap="round" opacity=".75" />
      {illustration || <g transform={`rotate(${name.length % 2 ? -3 : 3} 12 12)`}><Base x={4} y={4} width={16} height={16} color={color || ink} strokeWidth={strokeWidth} absoluteStrokeWidth={absoluteStrokeWidth} aria-hidden="true" /></g>}
      {children}
    </svg>;
  });
  Icon.displayName = `Sketch${name}`;
  return Icon;
}

export type { LucideIcon } from "lucide-react";

export const AlertTriangle = sketch("AlertTriangle", Icons.AlertTriangle);
export const ArrowDown = sketch("ArrowDown", Icons.ArrowDown);
export const ArrowLeft = sketch("ArrowLeft", Icons.ArrowLeft);
export const ArrowRight = sketch("ArrowRight", Icons.ArrowRight);
export const ArrowUpRight = sketch("ArrowUpRight", Icons.ArrowUpRight);
export const BookOpen = sketch("BookOpen", Icons.BookOpen);
export const Cable = sketch("Cable", Icons.Cable);
export const ChartNoAxesCombined = sketch("ChartNoAxesCombined", Icons.ChartNoAxesCombined);
export const Check = sketch("Check", Icons.Check);
export const CheckCircle2 = sketch("CheckCircle2", Icons.CheckCircle2);
export const ChevronDown = sketch("ChevronDown", Icons.ChevronDown);
export const ChevronRight = sketch("ChevronRight", Icons.ChevronRight);
export const ClipboardList = sketch("ClipboardList", Icons.ClipboardList);
export const Clock3 = sketch("Clock3", Icons.Clock3);
export const Crown = sketch("Crown", Icons.Crown);
export const Database = sketch("Database", Icons.Database);
export const FileSearch = sketch("FileSearch", Icons.FileSearch);
export const FileText = sketch("FileText", Icons.FileText);
export const FileWarning = sketch("FileWarning", Icons.FileWarning);
export const Folder = sketch("Folder", Icons.Folder);
export const FolderGit2 = sketch("FolderGit2", Icons.FolderGit2);
export const Gauge = sketch("Gauge", Icons.Gauge);
export const GitBranch = sketch("GitBranch", Icons.GitBranch);
export const GitCompareArrows = sketch("GitCompareArrows", Icons.GitCompareArrows);
export const GitPullRequest = sketch("GitPullRequest", Icons.GitPullRequest);
export const History = sketch("History", Icons.History);
export const Layers3 = sketch("Layers3", Icons.Layers3);
export const LayoutGrid = sketch("LayoutGrid", Icons.LayoutGrid);
export const ListTodo = sketch("ListTodo", Icons.ListTodo);
export const LoaderCircle = sketch("LoaderCircle", Icons.LoaderCircle);
export const LogIn = sketch("LogIn", Icons.LogIn);
export const MapPin = sketch("MapPin", Icons.MapPin);
export const LogOut = sketch("LogOut", Icons.LogOut);
export const MessageCircle = sketch("MessageCircle", Icons.MessageCircle);
export const MessageSquare = sketch("MessageSquare", Icons.MessageSquare);
export const MessagesSquare = sketch("MessagesSquare", Icons.MessagesSquare);
export const Network = sketch("Network", Icons.Network);
export const PanelLeftClose = sketch("PanelLeftClose", Icons.PanelLeftClose);
export const PanelLeftOpen = sketch("PanelLeftOpen", Icons.PanelLeftOpen);
export const Play = sketch("Play", Icons.Play);
export const Plus = sketch("Plus", Icons.Plus);
export const RefreshCcw = sketch("RefreshCcw", Icons.RefreshCcw);
export const RefreshCw = sketch("RefreshCw", Icons.RefreshCw);
export const RotateCcw = sketch("RotateCcw", Icons.RotateCcw);
export const Save = sketch("Save", Icons.Save);
export const Search = sketch("Search", Icons.Search);
export const SearchCheck = sketch("SearchCheck", Icons.SearchCheck);
export const Send = sketch("Send", Icons.Send);
export const Settings = sketch("Settings", Icons.Settings);
export const ShieldAlert = sketch("ShieldAlert", Icons.ShieldAlert);
export const ShieldCheck = sketch("ShieldCheck", Icons.ShieldCheck);
export const Sparkles = sketch("Sparkles", Icons.Sparkles);
export const Square = sketch("Square", Icons.Square);
export const TestTube2 = sketch("TestTube2", Icons.TestTube2);
export const ThumbsDown = sketch("ThumbsDown", Icons.ThumbsDown);
export const ThumbsUp = sketch("ThumbsUp", Icons.ThumbsUp);
export const Trash2 = sketch("Trash2", Icons.Trash2);
export const Upload = sketch("Upload", Icons.Upload);
export const UserRound = sketch("UserRound", Icons.UserRound);
export const Users = sketch("Users", Icons.Users);
export const Workflow = sketch("Workflow", Icons.Workflow);
export const Wrench = sketch("Wrench", Icons.Wrench);
export const X = sketch("X", Icons.X);
export const XCircle = sketch("XCircle", Icons.XCircle);
