import {join} from 'node:path';
import {tmpdir} from 'node:os';
// Vercel only lets a function write to its temporary folder, which is cleared from time to time.
// The web app runs from apps/web, but saved data belongs at the top of the repo.
const top=()=>{const here=process.cwd();return /[\\/]apps[\\/]web$/.test(here)?join(here,'..','..'):here;};
export const dataDir=()=>process.env.ALGO_DATA_DIR||(process.env.VERCEL?join(tmpdir(),'tradethesis'):join(top(),'.data'));
