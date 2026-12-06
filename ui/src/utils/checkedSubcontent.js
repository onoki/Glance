import { Extension } from "@tiptap/core";
import { Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { CHECKBOX_CHECKED } from "./editorListUtils.js";

export function checkedSubcontentDecorations(doc) {
  const lines = [];
  doc.descendants((node, pos, parent) => {
    if (node.type.name === "paragraph" && parent?.type.name === "listItem"
      && node.firstChild?.isText && node.firstChild.text.startsWith(CHECKBOX_CHECKED)) {
      lines.push(Decoration.node(pos, pos + node.nodeSize, { class: "checked-subcontent-line" }));
    }
  });
  return DecorationSet.create(doc, lines);
}

export const CheckedSubcontent = Extension.create({
  name: "checkedSubcontent",
  addProseMirrorPlugins() {
    return [new Plugin({ props: { decorations: state => checkedSubcontentDecorations(state.doc) } })];
  }
});
