// The app's database: one SQLite file in the data folder, using the SQLite built into Node.
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {dataDir} from './datadir.mjs';

let open=null;
function db(){
 const file=join(dataDir(),'tradethesis.db');
 if(open?.file===file)return open.db;
 const sqlite=process.getBuiltinModule?.('node:sqlite');
 if(!sqlite)throw Error('The database needs Node 22.13 or newer.');
 mkdirSync(dataDir(),{recursive:true});
 const next=new sqlite.DatabaseSync(file);
 // A null value records a deletion, so other browsers delete it too.
 next.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS store(key TEXT PRIMARY KEY, value TEXT, updated INTEGER NOT NULL)');
 open={file,db:next};
 return next;
}
export const readAll=()=>Object.fromEntries(db().prepare('SELECT key,value FROM store').all().map(r=>[r.key,r.value]));
// All of the changes are saved, or none of them.
export function write(changes){
 const d=db(),put=d.prepare('INSERT INTO store(key,value,updated) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated');
 d.exec('BEGIN');
 try{for(const [key,value] of Object.entries(changes))put.run(key,value,Date.now());d.exec('COMMIT');}
 catch(e){d.exec('ROLLBACK');throw e;}
}
