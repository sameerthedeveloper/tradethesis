import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../..',import.meta.url));
// One .env.local at the top of the repo. On Vercel the variables come from the dashboard instead.
// The installed desktop app keeps its keys outside the code, and points to them here.
for(const file of [process.env.TRADETHESIS_ENV,root+'.env.local',root+'.env'])if(file&&existsSync(file))process.loadEnvFile(file);
// Notes shown under Second brain. Point this elsewhere to use a vault kept outside the code.
process.env.SECOND_BRAIN_DIR||=root+'second brain';
const config={outputFileTracingRoot:root,turbopack:{root},poweredByHeader:false,
// tradethesis.cogniheim.com/install.sh serves the installer straight from the main branch, so there is only one copy.
async rewrites(){return [{source:'/install.sh',destination:'https://raw.githubusercontent.com/sameerthedeveloper/tradethesis/refs/heads/main/install.sh'}];},devIndicators:false,experimental:{cpus:2},async headers(){return [{source:'/:path*',headers:[
 {key:'X-Content-Type-Options',value:'nosniff'},{key:'X-Frame-Options',value:'DENY'},
 {key:'Referrer-Policy',value:'no-referrer'},{key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'}
]}]}};
export default config;
