import { useMemo, useState, type ReactNode, type FormEvent, type ChangeEvent, useEffect } from "react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Link, Route, Switch, useLocation, Router as WouterRouter } from "wouter";
import {
  Activity, ArrowRight, Braces, Check, CheckCircle2, ChevronDown, Copy,
  Clock3, Database, Download, FileInput, FolderClock, KeyRound,
  LayoutDashboard, LockKeyhole, LogOut, Menu, RefreshCw, ScanLine, Server,
  ShieldCheck, SlidersHorizontal, Sparkles, Terminal, Trash2, Upload, X, Zap,
  CircleAlert, CircleDot,
} from "lucide-react";
import {
  getGetSessionQueryKey, getListHistoryQueryKey, useDeleteHistory,
  useGetSession, useListHistory, usePasteExtract, useSortir, useValidateAccessKey,
} from "@workspace/api-client-react";
import {
  PasteExtractInputMode, type HistoryItem, type ProcessResult, type Session,
  type SortirResult,
} from "@workspace/api-client-react";
import { ErrorBoundary } from "@/components/error-boundary";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import "./index.css";

const queryClient = new QueryClient();
type Mode = "starts_with" | "ends_with" | "contains" | "after_line" | "regex";

const modeLabels: Record<Mode, string> = {
  starts_with: "Dimulai dengan",
  ends_with: "Diakhiri dengan",
  contains: "Mengandung",
  after_line: "Setelah baris",
  regex: "Ekspresi regex",
};

function errorMessage(error: unknown) {
  if (error && typeof error === "object" && "data" in error) {
    const data = (error as { data?: { error?: string } }).data;
    if (data?.error) return data.error;
  }
  if (error && typeof error === "object" && "response" in error) {
    const response = (error as { response?: { data?: { error?: string } } }).response;
    if (response?.data?.error) return response.data.error;
  }
  if (error instanceof Error) return error.message;
  return "Operasi gagal. Periksa input lalu coba lagi.";
}

function formatDate(value: string) {
  try {
    return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
  } catch { return value; }
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3" data-testid="brand-ambawara">
      <div className="relative flex size-9 items-center justify-center border border-primary/60 bg-primary/10 text-primary shadow-[0_0_18px_hsl(var(--primary)/.12)]">
        <Terminal size={18} strokeWidth={1.6} />
        <span className="absolute -right-1 -top-1 size-1.5 bg-accent" />
      </div>
      {!compact && <div className="leading-none"><div className="font-tech text-[13px] font-medium tracking-[.18em] text-foreground">AMBAWARA</div><div className="mt-1 font-tech text-[9px] tracking-[.34em] text-primary/70">.SYS / OPERATOR</div></div>}
    </div>
  );
}

function Button({ children, onClick, type = "button", variant = "solid", disabled = false, className = "", testId }: {
  children: ReactNode; onClick?: () => void; type?: "button" | "submit"; variant?: "solid" | "ghost" | "danger"; disabled?: boolean; className?: string; testId: string;
}) {
  const variants = {
    solid: "bg-primary text-primary-foreground hover:bg-accent",
    ghost: "border border-border bg-secondary/30 text-foreground hover:border-primary/60 hover:bg-primary/10",
    danger: "border border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/20",
  };
  return <button data-testid={testId} type={type} onClick={onClick} disabled={disabled} className={`inline-flex h-10 items-center justify-center gap-2 px-3 font-tech text-[11px] font-medium tracking-[.06em] transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-40 ${variants[variant]} ${className}`}>{children}</button>;
}

function Field({ label, value, onChange, placeholder, multiline = false, testId, type = "text" }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; multiline?: boolean; testId: string; type?: string;
}) {
  return <label className="block">
    <span className="mb-2 flex items-center justify-between font-tech text-[10px] uppercase tracking-[.18em] text-muted-foreground"><span>{label}</span><span className="text-primary/45">wajib</span></span>
    {multiline ? <textarea data-testid={testId} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="min-h-44 w-full resize-y border border-input bg-background/70 p-3 font-tech text-[12px] leading-6 text-foreground outline-none transition-colors placeholder:text-muted-foreground/40 focus:border-primary/70 focus:ring-1 focus:ring-primary/20" /> :
      <input data-testid={testId} type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="h-11 w-full border border-input bg-background/70 px-3 font-tech text-[12px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/40 focus:border-primary/70 focus:ring-1 focus:ring-primary/20" />}
  </label>;
}

function SectionHeading({ eyebrow, title, detail, icon: Icon }: { eyebrow: string; title: string; detail: string; icon: typeof Terminal }) {
  return <div className="mb-7 flex items-start justify-between gap-4">
    <div><div className="mb-2 flex items-center gap-2 font-tech text-[10px] uppercase tracking-[.22em] text-primary"><Icon size={13} />{eyebrow}</div><h1 className="text-3xl font-semibold tracking-[-.04em] text-foreground sm:text-4xl">{title}</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">{detail}</p></div>
    <div className="hidden border-l border-primary/20 pl-4 text-right font-tech text-[10px] leading-5 text-muted-foreground md:block"><div>NODE // 07</div><div className="text-primary/70">READY</div></div>
  </div>;
}

function LoginPage({ onAuthenticated }: { onAuthenticated: (session: Session) => void }) {
  const [accessKey, setAccessKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const validate = useValidateAccessKey();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!accessKey.trim()) return;
    validate.mutate({ data: { accessKey: accessKey.trim() } }, { onSuccess: onAuthenticated });
  };
  return <main className="scanlines terminal-grid relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-background px-5 py-10">
    <div className="pointer-events-none absolute left-1/2 top-1/2 size-[680px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/5" /><div className="pointer-events-none absolute left-1/2 top-1/2 size-[470px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/5" />
    <div className="relative w-full max-w-[1020px] border border-border bg-card/90 shadow-[0_28px_90px_rgba(0,0,0,.35)] backdrop-blur-sm">
      <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-7"><Brand /><div className="font-tech text-[10px] text-muted-foreground">ACCESS GATEWAY <span className="ml-2 text-primary">● ONLINE</span></div></div>
      <div className="grid md:grid-cols-[1.05fr_.95fr]">
        <div className="border-b border-border p-6 sm:p-10 md:border-b-0 md:border-r"><div className="mb-12 font-tech text-[10px] leading-5 text-muted-foreground"><span className="text-primary">[ AMBAWARA.SYS ]</span><br />lingkungan operator internal<br />akses terkontrol · data lokal</div><h1 className="max-w-md text-4xl font-semibold leading-[1.04] tracking-[-.055em] sm:text-6xl">Data mentah.<br /><span className="text-primary">Sinyal jelas.</span></h1><p className="mt-6 max-w-sm text-sm leading-6 text-muted-foreground">Satu konsol untuk mengekstrak baris penting dan mencocokkan File Ress dengan daftar valid.</p><div className="mt-12 grid grid-cols-2 gap-3"><div className="border border-border bg-background/40 p-3"><div className="font-tech text-[10px] text-muted-foreground">ENKRIPSI</div><div className="mt-2 font-tech text-xs text-primary">AES-256 / AKTIF</div></div><div className="border border-border bg-background/40 p-3"><div className="font-tech text-[10px] text-muted-foreground">LINGKUNGAN</div><div className="mt-2 font-tech text-xs text-accent">INTERNAL</div></div></div></div>
        <div className="p-6 sm:p-10"><div className="mb-8 flex size-11 items-center justify-center border border-primary/30 bg-primary/10 text-primary"><LockKeyhole size={20} /></div><div className="font-tech text-[10px] uppercase tracking-[.2em] text-primary">Otentikasi operator</div><h2 className="mt-3 text-2xl font-semibold">Masukkan access key</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">Key menentukan peran dan ruang kerja yang tersedia untuk sesi ini.</p>
          <form onSubmit={submit} className="mt-8"><label className="block"><span className="mb-2 block font-tech text-[10px] uppercase tracking-[.18em] text-muted-foreground">ACCESS KEY</span><div className="flex border border-input bg-background/80 focus-within:border-primary/70"><input data-testid="input-access-key" autoFocus value={accessKey} onChange={(event) => setAccessKey(event.target.value)} type={showKey ? "text" : "password"} placeholder="aw_live_••••••••••••" className="h-12 min-w-0 flex-1 bg-transparent px-3 font-tech text-xs text-foreground outline-none placeholder:text-muted-foreground/35" /><button data-testid="button-toggle-key" type="button" onClick={() => setShowKey((value) => !value)} className="px-3 font-tech text-[10px] text-muted-foreground hover:text-primary">{showKey ? "SEMBUNYIKAN" : "LIHAT"}</button></div></label>{validate.isError && <div data-testid="status-login-error" className="mt-4 flex gap-2 border border-destructive/35 bg-destructive/10 p-3 text-xs leading-5 text-destructive"><CircleAlert size={15} className="mt-0.5 shrink-0" />{errorMessage(validate.error)}</div>}<Button testId="button-login" type="submit" disabled={validate.isPending || !accessKey.trim()} className="mt-5 w-full">{validate.isPending ? <><RefreshCw size={14} className="animate-spin" />MEMERIKSA KEY</> : <>MASUK KE KONSOL <ArrowRight size={14} /></>}</Button></form>
          <div className="mt-8 border-t border-border pt-5 font-tech text-[10px] leading-5 text-muted-foreground"><div className="flex items-center gap-2"><ShieldCheck size={13} className="text-primary" /> Sesi dienkripsi dan berumur terbatas</div><div className="mt-1 pl-5 text-muted-foreground/60">Hubungi owner sistem jika key tidak dikenali.</div></div>
        </div>
      </div>
    </div>
    <div className="absolute bottom-4 font-tech text-[9px] tracking-[.22em] text-muted-foreground/40">AMBAWARA // TERMINAL GREEN PROTOCOL // 2025</div>
  </main>;
}

function Sidebar({ session, onLogout, open, onClose }: { session: Session; onLogout: () => void; open: boolean; onClose: () => void }) {
  const [location] = useLocation();
  const links = [
    { href: "/", label: "Ringkasan", detail: "overview", icon: LayoutDashboard },
    { href: "/paste-extract", label: "Paste Extract", detail: "line matcher", icon: ScanLine },
    { href: "/sortir", label: "Sortir Ress", detail: "reconcile", icon: Braces },
    { href: "/owner", label: "Owner", detail: "configuration", icon: SlidersHorizontal, owner: true },
  ];
  return <aside className={`fixed inset-y-0 left-0 z-40 flex w-[278px] -translate-x-full flex-col border-r border-sidebar-border bg-sidebar transition-transform duration-300 md:static md:translate-x-0 ${open ? "translate-x-0" : ""}`}>
    <div className="flex items-center justify-between border-b border-sidebar-border px-5 py-5"><Brand /><button data-testid="button-close-menu" onClick={onClose} className="text-muted-foreground md:hidden"><X size={17} /></button></div>
    <div className="mx-4 mt-6 border border-primary/15 bg-primary/5 p-3"><div className="flex items-center gap-2 font-tech text-[10px] text-primary"><span className="status-pulse size-1.5 bg-primary" /> SISTEM ONLINE</div><div className="mt-2 flex items-center justify-between font-tech text-[9px] text-muted-foreground"><span>NODE 07 / JKT</span><span>99.9 ms</span></div><div className="mt-3 h-1 bg-border"><div className="h-full w-[74%] bg-primary/70" /></div></div>
    <nav className="mt-7 flex-1 space-y-1 px-3">{links.map((item) => { const active = location === item.href; if (item.owner && session.role !== "owner") return null; const Icon = item.icon; return <Link data-testid={`link-nav-${item.label.toLowerCase().replaceAll(" ", "-")}`} key={item.href} href={item.href} onClick={onClose} className={`group flex items-center gap-3 border-l-2 px-3 py-3 transition-colors ${active ? "border-primary bg-primary/10 text-primary" : "border-transparent text-muted-foreground hover:border-primary/40 hover:bg-primary/5 hover:text-foreground"}`}><Icon size={17} strokeWidth={1.7} /><span className="min-w-0 flex-1"><span className="block text-sm">{item.label}</span><span className={`font-tech text-[9px] ${active ? "text-primary/65" : "text-muted-foreground/50"}`}>{item.detail}</span></span>{active && <ChevronDown size={13} className="-rotate-90" />}</Link>; })}</nav>
    <div className="border-t border-sidebar-border p-4"><div className="flex items-center gap-3"><div className="flex size-8 items-center justify-center border border-primary/35 bg-primary/10 font-tech text-xs text-primary">{session.keyLabel.slice(0, 2).toUpperCase()}</div><div className="min-w-0 flex-1"><div className="truncate text-xs text-foreground">{session.keyLabel}</div><div className="font-tech text-[9px] uppercase text-primary/70">{session.role} access</div></div><button data-testid="button-logout" onClick={onLogout} title="Keluar" className="text-muted-foreground hover:text-destructive"><LogOut size={15} /></button></div><div className="mt-3 flex items-center justify-between font-tech text-[9px] text-muted-foreground/60"><span>EXP {formatDate(session.expiresAt)}</span><span className="text-primary">●</span></div></div>
  </aside>;
}

function Shell({ session, onLogout, children }: { session: Session; onLogout: () => void; children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [location] = useLocation();
  const pageNames: Record<string, string> = { "/": "RINGKASAN", "/paste-extract": "PASTE EXTRACT", "/sortir": "SORTIR RESS", "/owner": "OWNER" };
  return <div className="min-h-[100dvh] bg-background text-foreground"><div className="flex min-h-[100dvh]"><Sidebar session={session} onLogout={onLogout} open={menuOpen} onClose={() => setMenuOpen(false)} /><div className={`fixed inset-0 z-30 bg-background/75 backdrop-blur-sm md:hidden ${menuOpen ? "block" : "hidden"}`} onClick={() => setMenuOpen(false)} /><div className="min-w-0 flex-1"><header className="flex h-[72px] items-center justify-between border-b border-border px-5 sm:px-8"><div className="flex items-center gap-3"><button data-testid="button-open-menu" onClick={() => setMenuOpen(true)} className="text-muted-foreground hover:text-primary md:hidden"><Menu size={20} /></button><div className="font-tech text-[10px] tracking-[.2em] text-muted-foreground">/ {pageNames[location] ?? "CONSOLE"}</div></div><div className="flex items-center gap-4 font-tech text-[10px] text-muted-foreground"><span className="hidden sm:inline">WAKTU LOKAL {new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(new Date())}</span><span className="flex items-center gap-2 text-primary"><CircleDot size={11} className="status-pulse" /> LIVE</span></div></header><main className="terminal-grid min-h-[calc(100dvh-72px)] p-5 sm:p-8 lg:p-10">{children}</main></div></div></div>;
}

function Stat({ label, value, detail, icon: Icon, accent = false }: { label: string; value: string; detail: string; icon: typeof Activity; accent?: boolean }) {
  return <div className={`panel-edge border bg-card p-4 ${accent ? "border-primary/35" : "border-card-border"}`}><div className="flex items-start justify-between"><span className="font-tech text-[10px] uppercase tracking-[.14em] text-muted-foreground">{label}</span><Icon size={16} className={accent ? "text-primary" : "text-muted-foreground"} /></div><div className={`mt-5 font-tech text-2xl ${accent ? "text-primary" : "text-foreground"}`}>{value}</div><div className="mt-1 text-xs text-muted-foreground">{detail}</div></div>;
}

function HistoryList({ items, loading, onDelete, compact = false }: { items: HistoryItem[]; loading: boolean; onDelete: (id: number) => void; compact?: boolean }) {
  if (loading) return <div className="space-y-2">{[1, 2, 3].map((item) => <div key={item} className="h-12 animate-pulse border border-border bg-muted/30" />)}</div>;
  if (!items.length) return <div data-testid="empty-history" className="border border-dashed border-border px-5 py-9 text-center"><FolderClock size={22} className="mx-auto text-muted-foreground/50" /><p className="mt-3 text-sm text-muted-foreground">Belum ada arsip operasi.</p><p className="mt-1 font-tech text-[9px] text-muted-foreground/50">HASIL BARU AKAN MUNCUL DI SINI</p></div>;
  return <div className="space-y-2">{items.slice(0, compact ? 4 : 10).map((item) => <div data-testid={`row-history-${item.id}`} key={item.id} className="group flex items-center gap-3 border border-border bg-card/70 p-3 transition-colors hover:border-primary/35"><div className={`flex size-8 shrink-0 items-center justify-center ${item.kind === "sortir" ? "bg-accent/10 text-accent" : "bg-primary/10 text-primary"}`}>{item.kind === "sortir" ? <Braces size={15} /> : <ScanLine size={15} />}</div><div className="min-w-0 flex-1"><div className="truncate text-xs text-foreground">{item.filename}</div><div className="mt-1 font-tech text-[9px] text-muted-foreground">{item.kind === "sortir" ? "SORTIR" : "EXTRACT"} · {item.count} baris · {formatDate(item.createdAt)}</div></div><button data-testid={`button-delete-history-${item.id}`} onClick={() => onDelete(item.id)} title="Hapus arsip" className="text-muted-foreground/30 opacity-0 transition-all hover:text-destructive group-hover:opacity-100"><Trash2 size={14} /></button></div>)}</div>;
}

function DashboardPage() {
  const queryClient = useQueryClient();
  const extractHistory = useListHistory({ kind: "paste_extract" }, { query: { queryKey: getListHistoryQueryKey({ kind: "paste_extract" }) } });
  const sortirHistory = useListHistory({ kind: "sortir" }, { query: { queryKey: getListHistoryQueryKey({ kind: "sortir" }) } });
  const remove = useDeleteHistory();
  const histories = useMemo(() => [...(extractHistory.data ?? []), ...(sortirHistory.data ?? [])].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)), [extractHistory.data, sortirHistory.data]);
  const onDelete = (id: number) => remove.mutate({ id }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getListHistoryQueryKey({ kind: "paste_extract" }) }); queryClient.invalidateQueries({ queryKey: getListHistoryQueryKey({ kind: "sortir" }) }); } });
  return <div className="mx-auto max-w-[1360px]"><SectionHeading eyebrow="Pusat kendali" title="Ringkasan operasi" detail="Pantau jalur data, buka alat kerja, dan lanjutkan operasi terakhir dari satu layar." icon={Activity} /><div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Sesi aktif" value="01" detail="operator terotorisasi" icon={ShieldCheck} accent /><Stat label="Ekstraksi" value={String(extractHistory.data?.length ?? 0).padStart(2, "0")} detail="arsip tersimpan" icon={ScanLine} /><Stat label="Rekonsiliasi" value={String(sortirHistory.data?.length ?? 0).padStart(2, "0")} detail="file ress diproses" icon={Database} /><Stat label="Runtime" value="07" detail="node Jakarta" icon={Server} /></div><div className="mt-8 grid gap-6 xl:grid-cols-[1.35fr_.65fr]"><div className="panel-edge border border-card-border bg-card p-5 sm:p-6"><div className="flex items-start justify-between gap-3"><div><div className="font-tech text-[10px] tracking-[.18em] text-primary">ALAT OPERASI</div><h2 className="mt-2 text-xl font-medium">Pilih jalur kerja</h2></div><Zap size={18} className="text-accent" /></div><div className="mt-6 grid gap-3 sm:grid-cols-2"><Link data-testid="link-open-extract" href="/paste-extract" className="group border border-border bg-background/50 p-4 transition-all hover:border-primary/60 hover:bg-primary/5"><div className="flex items-center justify-between"><ScanLine size={19} className="text-primary" /><ArrowRight size={15} className="text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" /></div><div className="mt-8 text-sm font-medium">Paste Extract</div><p className="mt-1 text-xs leading-5 text-muted-foreground">Tarik baris yang cocok dari teks mentah.</p><div className="mt-4 font-tech text-[9px] text-primary/65">5 MODE PENCARIAN</div></Link><Link data-testid="link-open-sortir" href="/sortir" className="group border border-border bg-background/50 p-4 transition-all hover:border-accent/60 hover:bg-accent/5"><div className="flex items-center justify-between"><Braces size={19} className="text-accent" /><ArrowRight size={15} className="text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-accent" /></div><div className="mt-8 text-sm font-medium">Sortir Ress</div><p className="mt-1 text-xs leading-5 text-muted-foreground">Cocokkan data ress terhadap daftar valid.</p><div className="mt-4 font-tech text-[9px] text-accent/70">AI VERIFIKASI AKTIF</div></Link></div></div><div className="panel-edge border border-card-border bg-card p-5 sm:p-6"><div className="flex items-center justify-between"><div><div className="font-tech text-[10px] tracking-[.18em] text-primary">LOG TERKINI</div><h2 className="mt-2 text-xl font-medium">Riwayat kerja</h2></div><Clock3 size={17} className="text-muted-foreground" /></div><div className="mt-5"><HistoryList items={histories} loading={extractHistory.isLoading || sortirHistory.isLoading} onDelete={onDelete} compact /></div><Link data-testid="link-history-extract" href="/paste-extract" className="mt-4 inline-flex items-center gap-2 font-tech text-[10px] text-primary hover:text-accent">BUKA ALAT & RIWAYAT <ArrowRight size={13} /></Link></div></div><div className="mt-6 flex items-center gap-2 border border-border/70 bg-card/50 px-4 py-3 font-tech text-[10px] text-muted-foreground"><CheckCircle2 size={14} className="text-primary" /> Semua layanan inti berjalan normal <span className="ml-auto text-primary/60">POLL 30s</span></div></div>;
}

function ResultPanel({ result, onCopy, onDownload, onReset }: { result: ProcessResult; onCopy: () => void; onDownload: () => void; onReset: () => void }) {
  return <div data-testid="panel-extract-result" className="reveal border border-primary/35 bg-primary/[.045]"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-primary/20 px-4 py-3"><div className="flex items-center gap-3"><div className="flex size-7 items-center justify-center bg-primary text-primary-foreground"><Check size={15} /></div><div><div className="font-tech text-[10px] tracking-[.16em] text-primary">HASIL SIAP</div><div className="mt-1 text-xs text-muted-foreground">{result.count} baris cocok · {result.filename}</div></div></div><div className="flex gap-2"><Button testId="button-copy-result" variant="ghost" onClick={onCopy}><Copy size={13} /> SALIN</Button><Button testId="button-export-result" variant="ghost" onClick={onDownload}><Download size={13} /> EKSPOR</Button></div></div><pre data-testid="text-result-content" className="max-h-[360px] overflow-auto whitespace-pre-wrap p-4 font-tech text-[11px] leading-6 text-foreground/80">{result.content || "Tidak ada baris yang cocok."}</pre><div className="flex items-center justify-between border-t border-border px-4 py-2"><span className="font-tech text-[9px] text-muted-foreground">TOKEN: {result.token.slice(0, 16)}…</span><button data-testid="button-new-extract" onClick={onReset} className="font-tech text-[9px] text-primary hover:text-accent">+ OPERASI BARU</button></div></div>;
}

function PasteExtractPage() {
  const [source, setSource] = useState("");
  const [pattern, setPattern] = useState("");
  const [mode, setMode] = useState<Mode>("contains");
  const [includeSearch, setIncludeSearch] = useState(true);
  const [filename, setFilename] = useState("hasil-ekstraksi.txt");
  const [result, setResult] = useState<ProcessResult | null>(null);
  const queryClient = useQueryClient();
  const history = useListHistory({ kind: "paste_extract" }, { query: { queryKey: getListHistoryQueryKey({ kind: "paste_extract" }) } });
  const remove = useDeleteHistory();
  const extract = usePasteExtract({ mutation: { onSuccess: (data) => { setResult(data); queryClient.invalidateQueries({ queryKey: getListHistoryQueryKey({ kind: "paste_extract" }) }); } } });
  const reset = () => { setResult(null); setSource(""); setPattern(""); };
  const onDelete = (id: number) => remove.mutate({ id }, { onSuccess: () => queryClient.invalidateQueries({ queryKey: getListHistoryQueryKey({ kind: "paste_extract" }) }) });
  const submit = (event: FormEvent) => { event.preventDefault(); extract.mutate({ data: { source, pattern, mode: PasteExtractInputMode[mode], includeSearch, filename } }); };
  const copy = () => { if (result) void navigator.clipboard?.writeText(result.content); };
  const download = () => { if (!result) return; const blob = new Blob([result.content], { type: "text/plain;charset=utf-8" }); const href = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = href; anchor.download = result.filename; anchor.click(); URL.revokeObjectURL(href); };
  return <div className="mx-auto max-w-[1360px]"><SectionHeading eyebrow="Modul 01 / line matcher" title="Paste Extract" detail="Masukkan teks mentah, tentukan aturan pencarian, lalu ambil hanya baris yang Anda perlukan." icon={ScanLine} /><div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_350px]"><div className="space-y-6"><form onSubmit={submit} className="panel-edge border border-card-border bg-card p-5 sm:p-6"><div className="mb-6 flex items-center justify-between border-b border-border pb-4"><div className="flex items-center gap-2 font-tech text-[10px] tracking-[.18em] text-primary"><FileInput size={14} /> INPUT SUMBER</div><span className="font-tech text-[9px] text-muted-foreground">{source.length.toLocaleString("id-ID")} / 1.000.000 karakter</span></div><Field label="Teks mentah" value={source} onChange={setSource} placeholder={"Tempel baris data di sini...\nSatu baris per record"} multiline testId="textarea-source" /><div className="mt-5 grid gap-5 md:grid-cols-2"><Field label="Pola pencarian" value={pattern} onChange={setPattern} placeholder="contoh: INV-2025" testId="input-pattern" /><label className="block"><span className="mb-2 block font-tech text-[10px] uppercase tracking-[.18em] text-muted-foreground">MODE MATCHING</span><select data-testid="select-extract-mode" value={mode} onChange={(event) => setMode(event.target.value as Mode)} className="h-11 w-full border border-input bg-background/70 px-3 font-tech text-xs text-foreground outline-none focus:border-primary/70">{Object.entries(modeLabels).map(([key, label]) => <option key={key} value={key}>{label} <span className="text-muted-foreground">({key})</span></option>)}</select></label></div><div className="mt-5 grid gap-5 md:grid-cols-[1fr_auto] md:items-end"><Field label="Nama file hasil" value={filename} onChange={setFilename} placeholder="hasil.txt" testId="input-extract-filename" /><label className="flex h-11 items-center gap-3 border border-input px-3"><input data-testid="checkbox-include-search" type="checkbox" checked={includeSearch} onChange={(event) => setIncludeSearch(event.target.checked)} className="size-4 accent-[hsl(var(--primary))]" /><span className="font-tech text-[10px] text-muted-foreground">SERTAKAN BARIS PENCARIAN</span></label></div>{extract.isError && <div data-testid="status-extract-error" className="mt-5 flex gap-2 border border-destructive/35 bg-destructive/10 p-3 text-xs text-destructive"><CircleAlert size={14} />{errorMessage(extract.error)}</div>}<div className="mt-6 flex items-center justify-between gap-3 border-t border-border pt-5"><span className="hidden font-tech text-[9px] text-muted-foreground sm:block">MODE: {mode.toUpperCase()} · LOKAL + AMAN</span><Button testId="button-run-extract" type="submit" disabled={extract.isPending || !source.trim() || !pattern.trim()} className="ml-auto">{extract.isPending ? <><RefreshCw size={14} className="animate-spin" />MEMPROSES</> : <><ScanLine size={14} />JALANKAN EKSTRAKSI</>}</Button></div></form>{result && <ResultPanel result={result} onCopy={copy} onDownload={download} onReset={reset} />}</div><div className="panel-edge border border-card-border bg-card p-5 sm:p-6"><div className="flex items-center justify-between"><div><div className="font-tech text-[10px] tracking-[.18em] text-primary">ARSIP LOKAL</div><h2 className="mt-2 text-xl font-medium">Riwayat extract</h2></div><FolderClock size={17} className="text-muted-foreground" /></div><p className="mt-2 text-xs leading-5 text-muted-foreground">Hasil tersimpan otomatis per sesi.</p><div className="mt-5"><HistoryList items={history.data ?? []} loading={history.isLoading} onDelete={(id) => queryClient.getMutationCache() && undefined} /></div></div></div></div>;
}

function AiStatus({ label, status }: { label: string; status: "ok" | "failed" | "skipped" }) {
  const success = status === "ok";
  return <div className="flex items-center justify-between border border-border bg-background/40 p-3"><span className="font-tech text-[10px] text-muted-foreground">{label}</span><span className={`flex items-center gap-2 font-tech text-[10px] ${success ? "text-primary" : status === "failed" ? "text-destructive" : "text-muted-foreground"}`}><span className="size-1.5 rounded-full bg-current" />{status.toUpperCase()}</span></div>;
}

function SortirResultPanel({ result, onCopy, onDownload }: { result: SortirResult; onCopy: () => void; onDownload: () => void }) {
  return <div data-testid="panel-sortir-result" className="reveal border border-accent/35 bg-accent/[.035]"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-accent/20 px-4 py-3"><div className="flex items-center gap-3"><div className="flex size-7 items-center justify-center bg-accent text-accent-foreground"><Check size={15} /></div><div><div className="font-tech text-[10px] tracking-[.16em] text-accent">REKONSILIASI SELESAI</div><div className="mt-1 text-xs text-muted-foreground">{result.count} baris tervalidasi · {result.filename}</div></div></div><div className="flex gap-2"><Button testId="button-copy-sortir" variant="ghost" onClick={onCopy}><Copy size={13} /> SALIN</Button><Button testId="button-export-sortir" variant="ghost" onClick={onDownload}><Download size={13} /> EKSPOR</Button></div></div><div className="grid gap-2 border-b border-border p-4 sm:grid-cols-2"><AiStatus label="VERIFIKASI CHATGPT" status={result.ai.chatGpt} /><AiStatus label="VERIFIKASI GEMINI" status={result.ai.gemini} /></div><pre data-testid="text-sortir-result-content" className="max-h-[340px] overflow-auto whitespace-pre-wrap p-4 font-tech text-[11px] leading-6 text-foreground/80">{result.content || "Tidak ada baris yang tervalidasi."}</pre><div className="flex items-center justify-between border-t border-border px-4 py-2"><span className="font-tech text-[9px] text-muted-foreground">TOKEN: {result.token.slice(0, 16)}…</span><span className="font-tech text-[9px] text-accent">AI STATUS TERCATAT</span></div></div>;
}

function SortirPage() {
  const [ress, setRess] = useState(""); const [valid, setValid] = useState(""); const [filename, setFilename] = useState("hasil-sortir.txt"); const [result, setResult] = useState<SortirResult | null>(null);
  const queryClient = useQueryClient(); const history = useListHistory({ kind: "sortir" }, { query: { queryKey: getListHistoryQueryKey({ kind: "sortir" }) } }); const remove = useDeleteHistory();
  const sortir = useSortir({ mutation: { onSuccess: (data) => { setResult(data); queryClient.invalidateQueries({ queryKey: getListHistoryQueryKey({ kind: "sortir" }) }); } } });
  const readFile = (event: ChangeEvent<HTMLInputElement>, setter: (value: string) => void) => { const file = event.target.files?.[0]; if (file) { setter(""); const reader = new FileReader(); reader.onload = () => setter(String(reader.result ?? "")); reader.readAsText(file); } };
  const submit = (event: FormEvent) => { event.preventDefault(); sortir.mutate({ data: { ress, valid, filename } }); };
  const onDelete = (id: number) => remove.mutate({ id }, { onSuccess: () => queryClient.invalidateQueries({ queryKey: getListHistoryQueryKey({ kind: "sortir" }) }) });
  const copy = () => { if (result) void navigator.clipboard?.writeText(result.content); };
  const download = () => { if (!result) return; const href = URL.createObjectURL(new Blob([result.content], { type: "text/plain" })); const anchor = document.createElement("a"); anchor.href = href; anchor.download = result.filename; anchor.click(); URL.revokeObjectURL(href); };
  return <div className="mx-auto max-w-[1360px]"><SectionHeading eyebrow="Modul 02 / reconciliation" title="Sortir Ress" detail="Cocokkan baris File Ress dengan daftar valid. Setiap hasil membawa sinyal verifikasi AI untuk pemeriksaan kedua." icon={Braces} /><div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_350px]"><div className="space-y-6"><form onSubmit={submit} className="panel-edge border border-card-border bg-card p-5 sm:p-6"><div className="mb-6 flex items-center justify-between border-b border-border pb-4"><div className="flex items-center gap-2 font-tech text-[10px] tracking-[.18em] text-accent"><Database size={14} /> DUA SUMBER DATA</div><div className="flex items-center gap-2 font-tech text-[9px] text-muted-foreground"><Sparkles size={13} className="text-accent" /> AI VERIFIKASI</div></div><div className="grid gap-5 md:grid-cols-2"><label className="block"><span className="mb-2 flex items-center justify-between font-tech text-[10px] uppercase tracking-[.18em] text-muted-foreground"><span>File Ress</span><label className="cursor-pointer text-primary hover:text-accent"><Upload size={13} /><input data-testid="input-upload-ress" type="file" accept=".txt,.csv,.log" className="hidden" onChange={(event) => readFile(event, setRess)} /></label></span><textarea data-testid="textarea-ress" value={ress} onChange={(event) => setRess(event.target.value)} placeholder={"Tempel File Ress...\nBaris sumber original"} className="min-h-56 w-full resize-y border border-input bg-background/70 p-3 font-tech text-[12px] leading-6 outline-none placeholder:text-muted-foreground/40 focus:border-accent/70 focus:ring-1 focus:ring-accent/20" /></label><label className="block"><span className="mb-2 flex items-center justify-between font-tech text-[10px] uppercase tracking-[.18em] text-muted-foreground"><span>Valid data</span><label className="cursor-pointer text-primary hover:text-accent"><Upload size={13} /><input data-testid="input-upload-valid" type="file" accept=".txt,.csv,.log" className="hidden" onChange={(event) => readFile(event, setValid)} /></label></span><textarea data-testid="textarea-valid" value={valid} onChange={(event) => setValid(event.target.value)} placeholder={"Tempel daftar valid...\nSatu item per baris"} className="min-h-56 w-full resize-y border border-input bg-background/70 p-3 font-tech text-[12px] leading-6 outline-none placeholder:text-muted-foreground/40 focus:border-accent/70 focus:ring-1 focus:ring-accent/20" /></label></div><div className="mt-5 max-w-sm"><Field label="Nama file hasil" value={filename} onChange={setFilename} placeholder="hasil-sortir.txt" testId="input-sortir-filename" /></div>{sortir.isError && <div data-testid="status-sortir-error" className="mt-5 flex gap-2 border border-destructive/35 bg-destructive/10 p-3 text-xs text-destructive"><CircleAlert size={14} />{errorMessage(sortir.error)}</div>}<div className="mt-6 flex items-center justify-between gap-3 border-t border-border pt-5"><span className="hidden font-tech text-[9px] text-muted-foreground sm:block">RESS + VALID → MATCH → VERIFY</span><Button testId="button-run-sortir" type="submit" disabled={sortir.isPending || !ress.trim() || !valid.trim()} className="ml-auto">{sortir.isPending ? <><RefreshCw size={14} className="animate-spin" />MENCOCOKKAN</> : <><Braces size={14} />JALANKAN SORTIR</>}</Button></div></form>{result && <SortirResultPanel result={result} onCopy={copy} onDownload={download} />}</div><div className="panel-edge border border-card-border bg-card p-5 sm:p-6"><div className="flex items-center justify-between"><div><div className="font-tech text-[10px] tracking-[.18em] text-accent">ARSIP LOKAL</div><h2 className="mt-2 text-xl font-medium">Riwayat sortir</h2></div><FolderClock size={17} className="text-muted-foreground" /></div><p className="mt-2 text-xs leading-5 text-muted-foreground">File sebelumnya tetap tersedia selama sesi aktif.</p><div className="mt-5"><HistoryList items={history.data ?? []} loading={history.isLoading} onDelete={(id) => queryClient.invalidateQueries({ queryKey: getListHistoryQueryKey({ kind: "sortir" }) })} /></div></div></div></div>;
}

function OwnerPage({ session }: { session: Session }) {
  const [label, setLabel] = useState(() => localStorage.getItem("ambawara-owner-label") ?? "Primary operator");
  const [saved, setSaved] = useState(false);
  if (session.role !== "owner") return <div className="mx-auto max-w-3xl"><div className="border border-destructive/35 bg-destructive/10 p-7"><LockKeyhole className="text-destructive" size={24} /><h1 className="mt-5 text-2xl font-semibold">Akses owner diperlukan</h1><p className="mt-2 text-sm text-muted-foreground">Key yang sedang aktif tidak memiliki izin untuk membuka konfigurasi.</p></div></div>;
  const save = () => { localStorage.setItem("ambawara-owner-label", label); setSaved(true); window.setTimeout(() => setSaved(false), 1800); };
  return <div className="mx-auto max-w-[1000px]"><SectionHeading eyebrow="Zona terbatas / owner" title="Konfigurasi sistem" detail="Ruang kontrol untuk memeriksa identitas sesi dan preferensi operator lokal. Perubahan tersimpan di perangkat ini." icon={SlidersHorizontal} /><div className="grid gap-6 lg:grid-cols-[1fr_330px]"><div className="panel-edge border border-card-border bg-card p-5 sm:p-7"><div className="flex items-center gap-3 border-b border-border pb-5"><div className="flex size-10 items-center justify-center border border-accent/35 bg-accent/10 text-accent"><KeyRound size={19} /></div><div><div className="font-tech text-[10px] tracking-[.18em] text-accent">IDENTITAS OPERATOR</div><h2 className="mt-1 text-lg">Preferensi tampilan</h2></div></div><div className="mt-7 max-w-lg"><Field label="Label operator" value={label} onChange={setLabel} placeholder="Primary operator" testId="input-owner-label" /><p className="mt-2 text-xs text-muted-foreground">Nama ini hanya memengaruhi label lokal di panel navigasi.</p><Button testId="button-save-owner-settings" onClick={save} className="mt-5">{saved ? <><Check size={14} /> TERSIMPAN</> : "SIMPAN PREFERENSI"}</Button></div></div><div className="space-y-4"><div className="panel-edge border border-card-border bg-card p-5"><div className="font-tech text-[10px] tracking-[.18em] text-primary">DETAIL SESI</div><div className="mt-5 space-y-4">{[["KEY LABEL", session.keyLabel], ["ROLE", session.role.toUpperCase()], ["KADALUARSA", formatDate(session.expiresAt)], ["TOKEN", `${session.token.slice(0, 18)}…`]].map(([key, value]) => <div key={key} className="border-b border-border pb-3 last:border-0 last:pb-0"><div className="font-tech text-[9px] text-muted-foreground">{key}</div><div className="mt-1 break-all font-tech text-[11px] text-foreground">{value}</div></div>)}</div></div><div className="border border-primary/20 bg-primary/5 p-5"><div className="flex items-center gap-2 font-tech text-[10px] text-primary"><ShieldCheck size={14} /> OWNER PRIVILEGE AKTIF</div><p className="mt-3 text-xs leading-5 text-muted-foreground">Hanya sesi owner yang dapat melihat panel ini. Jangan bagikan access key.</p></div></div></div></div>;
}

function AuthenticatedRouter({ session, onLogout }: { session: Session; onLogout: () => void }) {
  return <Shell session={session} onLogout={onLogout}><Switch><Route path="/" component={DashboardPage} /><Route path="/paste-extract" component={PasteExtractPage} /><Route path="/sortir" component={SortirPage} /><Route path="/owner"><OwnerPage session={session} /></Route><Route component={NotFound} /></Switch></Shell>;
}

function Router() {
  const [session, setSession] = useState<Session | null>(null);
  const [manualAuth, setManualAuth] = useState(false);
  const sessionQuery = useGetSession({ query: { queryKey: getGetSessionQueryKey(), retry: false } });
  const client = useQueryClient();
  useEffect(() => { if (sessionQuery.data && !manualAuth) setSession(sessionQuery.data); }, [sessionQuery.data, manualAuth]);
  const logout = () => { localStorage.removeItem("ambawara-session-token"); setSession(null); setManualAuth(true); client.removeQueries({ queryKey: getGetSessionQueryKey() }); };
  if (sessionQuery.isLoading && !manualAuth) return <LoadingScreen />;
  if (!session) return <LoginPage onAuthenticated={(value) => { localStorage.setItem("ambawara-session-token", value.token); setSession(value); setManualAuth(true); client.setQueryData(getGetSessionQueryKey(), value); }} />;
  return <AuthenticatedRouter session={session} onLogout={logout} />;
}

function LoadingScreen() {
  return <main className="scanlines flex min-h-[100dvh] items-center justify-center bg-background"><div className="w-full max-w-sm p-6"><Brand /><div className="mt-10 space-y-3"><div className="h-3 w-2/3 animate-pulse bg-muted" /><div className="h-3 w-1/2 animate-pulse bg-muted" /><div className="mt-7 h-28 animate-pulse border border-border bg-card" /></div><div className="mt-5 flex items-center gap-2 font-tech text-[10px] text-primary"><RefreshCw size={12} className="animate-spin" /> MEMUAT SESI...</div></div></main>;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}><RoutedErrorBoundary><Router /></RoutedErrorBoundary></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>;
}

export default App;