import assert from 'node:assert/strict';
import { revealCaret } from '../src/utils/editorVisibility.js';
import { titleJoinPosition } from '../src/utils/taskUtils.js';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { EditorState, TextSelection } from 'prosemirror-state';
import { checkedSubcontentDecorations } from '../src/utils/checkedSubcontent.js';

const schema = getSchema([StarterKit]);
const paragraph = text => schema.nodes.paragraph.create(null, schema.text(text));
const item = (...content) => schema.nodes.listItem.create(null, content);
const bullets = (...items) => schema.nodes.bulletList.create(null, items);
const doc = schema.nodes.doc.create(null, bullets(
  item(paragraph('☑ Finished'), bullets(item(paragraph('☐ Nested work')))),
  item(paragraph('Other work')),
  item(paragraph('☑ Already checked'))
));
const decoratedText = doc => checkedSubcontentDecorations(doc).find().map(line => doc.nodeAt(line.from).textContent);
assert.deepEqual(decoratedText(doc), ['☑ Finished', '☑ Already checked']);
const state = EditorState.create({ doc, selection: TextSelection.create(doc, 13) });
const typed = state.tr.insertText(' and edited').doc;
assert.deepEqual(decoratedText(typed), ['☑ Finished and edited', '☑ Already checked']);
const pasted = state.tr.insert(13, schema.text(' and pasted', [schema.marks.bold.create()])).doc;
assert.deepEqual(decoratedText(pasted), ['☑ Finished and pasted', '☑ Already checked']);
const split = state.tr.split(13).doc;
assert.equal(checkedSubcontentDecorations(split).find().length, 2, 'new paragraphs do not inherit the strike');
assert.deepEqual(decoratedText(state.tr.delete(3, 5).doc), ['☑ Already checked']);

assert.equal(titleJoinPosition({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'A😀',marks:[{type:'bold'}]},{type:'hardBreak'},{type:'text',text:'B'}]}]}), 6);
assert.equal(titleJoinPosition({type:'doc',content:[{type:'paragraph'}]}), 1);
const container = { scrollTop: 40, clientHeight: 200, getBoundingClientRect: () => ({top:10}), parentElement:null };
globalThis.getComputedStyle = () => ({overflowY:'auto'});
let caret = {top:190,bottom:202};
const editor = {view:{hasFocus:()=>true,dom:{parentElement:container},coordsAtPos:()=>caret},state:{selection:{head:1}}};
revealCaret(editor);
assert.equal(container.scrollTop,64, 'reserve room below caret');
caret={top:70,bottom:82}; revealCaret(editor);
assert.equal(container.scrollTop,64,'editing a visible earlier row does not jump to bottom');
caret={top:5,bottom:17}; revealCaret(editor);
assert.equal(container.scrollTop,55,'reveal caret above viewport');
editor.view.hasFocus=()=>false; caret={top:500,bottom:512}; revealCaret(editor);
assert.equal(container.scrollTop,55,'background editors cannot steal scroll');
delete globalThis.getComputedStyle;
console.log('Merge boundary and caret scrolling passed');
