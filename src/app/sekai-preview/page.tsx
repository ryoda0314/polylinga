import { notFound } from "next/navigation";
import { isLang } from "@/lib/langs";
import { loadWorld } from "@/lib/sekai/load";
import { isWorldLang, type WorldLang } from "@/lib/sekai/words";
import { LAUNCH_NATIVE } from "@/lib/settings";
import { SekaiPlayer } from "../app/sekai/SekaiPlayer";
import app from "../app/app.module.css";

export const metadata = { title: "ことのせかい（プレビュー）" };

// Development only: ことのせかい without signing in, to look at it and drive it in a headless browser. The world and its
// sentences are the real ones (approved library sentences are readable signed out); the parts that need an account
// (the memo, the library's word rain, the correction) are left out. Never served in production.
export default async function SekaiPreviewPage({ searchParams }: PageProps<"/sekai-preview">) {
  if (process.env.NODE_ENV === "production") notFound();
  const { lang } = await searchParams;
  const target: WorldLang = isLang(lang) && isWorldLang(lang) ? lang : "ko";
  const world = await loadWorld(target, null);
  return (
    <div className={app.shell} data-accent="rain">
      <main className={app.main} style={{ paddingBottom: 0 }}>
        <SekaiPlayer world={world} native={LAUNCH_NATIVE} target={target} rate={1} preview />
      </main>
    </div>
  );
}
