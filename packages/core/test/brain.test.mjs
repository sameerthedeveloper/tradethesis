import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {brain,search,notesFor,cited} from '../src/brain.mjs';

test('second brain: catalogue, search, chat notes and citations',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tt-brain-'));
 try{
  await mkdir(join(dir,'wiki','concepts'),{recursive:true});
  await mkdir(join(dir,'raw'));
  await writeFile(join(dir,'raw','secret.md'),'# Not a note');
  await writeFile(join(dir,'wiki','index.md'),'# Index\n\n## Concepts\n\n**Indicators**\n- [[macd]] — dual average crossover\n  and histogram.\n');
  await writeFile(join(dir,'wiki','concepts','macd.md'),'---\ntype: concept\nname: MACD\n---\n\n# MACD\n\nSee [[trend|the trend]].');
  await writeFile(join(dir,'wiki','concepts','trend.md'),'---\ntype: concept\n---\n\n# Trend\n\nPeaks and troughs.');
  process.env.SECOND_BRAIN_DIR=dir;
  const data=await brain();
  assert.deepEqual([...data.pages.keys()].sort(),['macd','trend']);
  assert.deepEqual(data.groups.map(g=>[g.name,g.slugs]),[['Indicators',['macd']],['Other notes',['trend']]]);
  assert.equal(data.pages.get('macd').summary,'dual average crossover and histogram.');
  assert.deepEqual(data.pages.get('macd').links,['trend']);
  assert.equal(search(data,'what is MACD?')[0].page.slug,'macd');
  assert.deepEqual((await notesFor('explain macd')).map(n=>n.slug),['macd']);
  assert.deepEqual(await notesFor('hello there'),[]);
  assert.deepEqual(cited('Read [[macd]] first.',await notesFor('macd')),{text:'Read MACD first.',sources:[{slug:'macd',title:'MACD'}]});
  assert.equal(cited('Two averages cross. [[macd]]\nDone.',await notesFor('macd')).text,'Two averages cross.\nDone.');
  process.env.SECOND_BRAIN_DIR=join(dir,'missing');
  assert.equal(await brain(),null);
 }finally{delete process.env.SECOND_BRAIN_DIR;await rm(dir,{recursive:true,force:true});}
});
