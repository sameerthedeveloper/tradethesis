import {aiStatus} from '@tradethesis/core/ai.mjs';
import {sessionUser} from '@tradethesis/auth';
import {claudeAvailable} from '@tradethesis/core/claude.mjs';
import {growwEnabled} from '@tradethesis/core/groww.mjs';
import {presets} from '@tradethesis/core/engine.mjs';
import {allowed,json} from '../../../lib/http.mjs';
export const dynamic='force-dynamic';
export function GET(req){return allowed(req)?json({groww:growwEnabled(),claude:claudeAvailable(),ai:aiStatus(),user:sessionUser(req),mcp:!process.env.VERCEL,presets,mac:process.platform==='darwin'}):json({error:'Sign in required.'},403);}
