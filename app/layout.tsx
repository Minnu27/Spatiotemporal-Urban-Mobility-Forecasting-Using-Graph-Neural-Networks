import type { Metadata } from 'next';
import './globals.css';
import './dashboard.css';
import './forecast-gallery.css';
import './daylight.css';
import './evidence.css';
import './demand.css';
import {ChatSession} from '@/components/chat-state';
export const metadata:Metadata={title:'UrbanFlow · NYC Mobility Intelligence',description:'Predict hourly NYC taxi demand, explore zone forecasts and mobility research, and estimate taxi fares.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><ChatSession>{children}</ChatSession></body></html>;}
