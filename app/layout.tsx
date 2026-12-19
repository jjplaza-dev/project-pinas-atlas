import "./globals.css";
import {Bricolage_Grotesque} from "next/font/google";
const f=Bricolage_Grotesque({subsets:["latin"],variable:"--font-b"});
export const metadata={title:"Philippine Provincial Statistics Map",description:"Search a statistic and see it across every province."};
export default function L({children}:{children:React.ReactNode}){return <html lang="en" className={f.variable}><body>{children}</body></html>}
