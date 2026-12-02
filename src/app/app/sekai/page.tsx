import { requireUser } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { loadWorld } from "@/lib/sekai/load";
import { isWorldLang } from "@/lib/sekai/words";
import { requireSettings } from "@/lib/settings";
import app from "../app.module.css";
import { SekaiPlayer } from "./SekaiPlayer";

export const metadata = { title: "ことのせかい" };

// ことのせかい (prototype): words met by doing things in a small world, then bathed in and said, without leaving it.
export default async function SekaiPage() {
  const [settings, { user }] = await Promise.all([requireSettings(), requireUser()]);
  const target = settings.targetLang;
  if (!isWorldLang(target)) return <p className={app.body}>{getDict(settings.nativeLang).sekai.noLang}</p>;
  const world = await loadWorld(target, user.id);
  return <SekaiPlayer world={world} native={settings.nativeLang} target={target} rate={settings.speechRate} />;
}
