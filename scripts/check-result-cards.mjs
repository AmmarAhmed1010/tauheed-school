import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import * as M from './fixtures/management.ts';
import {populateDemo} from './fixtures/population.ts';
import {resultSessions,buildResultCard} from '../lib/result-cards.ts';
import {createResultCardPdf} from '../lib/result-card-pdf.ts';
import {PDFDocument} from 'pdf-lib';
const d=populateDemo(M.createManagementSeed({})),session=resultSessions(d,'c1')[0];
assert.equal(session.key,'demo-term-c1');
const student=d.students.find(s=>s.id==='s1'),card=buildResultCard(d,student.id,session.key,{role:'Student',id:'s1'});
assert.equal(card.rows.length,6);assert.equal(card.total,600);assert.equal(card.overall,'Pass');assert.equal(card.obtained,card.rows.reduce((n,r)=>n+r.obtained,0));assert.equal(card.percentage,M.round(card.obtained/600*100));
const failStudent=d.students.filter(s=>s.classId==='c1')[5];assert.equal(buildResultCard(d,failStudent.id,session.key).overall,'Fail');
assert.throws(()=>buildResultCard(d,'s2',session.key,{role:'Student',id:'s1'}));assert.throws(()=>buildResultCard(d,'s1',session.key,{role:'Teacher',id:'t3'}));
const pending=structuredClone(d),hidden=pending.academic.exams.find(e=>e.sessionId===session.key);hidden.published=false;const privateMark=pending.academic.marks.find(m=>m.examId===hidden.id&&m.studentId==='s1');privateMark.score=99;
const partial=buildResultCard(pending,'s1',session.key);assert.equal(partial.overall,'Pending');assert.equal(partial.percentage,null);assert.equal(partial.rows.find(r=>r.subject===hidden.subject).obtained,null);assert.equal(partial.released,5);
const zero=structuredClone(d),mark=zero.academic.marks.find(m=>m.examId===hidden.id&&m.studentId==='s1');mark.score=0;const zeroCard=buildResultCard(zero,'s1',session.key);assert.equal(zeroCard.rows.find(r=>r.subject===hidden.subject).obtained,0);assert.equal(zeroCard.overall,'Fail');
const bytes=await createResultCardPdf(card),pdf=await PDFDocument.load(bytes);assert.equal(pdf.getPageCount(),1);assert.equal(Math.round(pdf.getPage(0).getWidth()),595);
if(process.argv.includes('--write-pdf')){await writeFile('C:/demo/school-result-card-qa.pdf',bytes);console.log('Saved PDF proof to C:/demo/school-result-card-qa.pdf');}
console.log('Passed result cards: six subjects, totals, percentage, individual/overall pass-fail, zero marks, pending/draft privacy, role scope and A4 PDF output.');
