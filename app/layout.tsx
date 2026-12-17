import type { Metadata } from "next";
import "./globals.css";
import {BOT_CONFIG} from "../lib/bot-config";
export const metadata: Metadata = { title: BOT_CONFIG.name, description: BOT_CONFIG.mode==="demo"?"Random practice signals only.":"Live market candle analysis and research signals.", icons: {icon:"/favicon.svg"} };
export default function RootLayout({children}: {children:React.ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
