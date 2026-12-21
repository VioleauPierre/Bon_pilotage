import { strToU8, zipSync } from "fflate";

type Cell = string | number;
type Sheet = { name: string; rows: Cell[][] };

const spreadsheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const documentRelationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRelationships = "http://schemas.openxmlformats.org/package/2006/relationships";

function xmlText(value: string) {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function columnName(index: number) {
  let name = "";
  for (let column = index + 1; column > 0; column = Math.floor((column - 1) / 26)) {
    name = String.fromCharCode(65 + (column - 1) % 26) + name;
  }
  return name;
}

export function createHoursWorkbook(sheets: Sheet[]) {
  const files: Record<string, Uint8Array> = {};
  const write = (path: string, xml: string) => {
    files[path] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${xml}`);
  };
  write("[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
    ${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}
  </Types>`);
  write("_rels/.rels", `<Relationships xmlns="${packageRelationships}">
    <Relationship Id="rId1" Type="${documentRelationships}/officeDocument" Target="xl/workbook.xml"/>
  </Relationships>`);
  write("xl/workbook.xml", `<workbook xmlns="${spreadsheet}" xmlns:r="${documentRelationships}"><sheets>
    ${sheets.map(({ name }, i) => `<sheet name="${xmlText(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}
  </sheets></workbook>`);
  write("xl/_rels/workbook.xml.rels", `<Relationships xmlns="${packageRelationships}">
    ${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${documentRelationships}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}
  </Relationships>`);
  for (const [sheetIndex, { rows }] of sheets.entries()) {
    const content = rows.map((row, i) => {
      const rowNumber = i + 1;
      const cells = row.map((value, j) => {
        const address = `${columnName(j)}${rowNumber}`;
        return typeof value === "number"
          ? `<c r="${address}"><v>${value}</v></c>`
          : `<c r="${address}" t="inlineStr"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`;
      });
      return `<row r="${rowNumber}">${cells.join("")}</row>`;
    });
    write(`xl/worksheets/sheet${sheetIndex + 1}.xml`, `<worksheet xmlns="${spreadsheet}">
      <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
      <cols><col min="1" max="1" width="30" customWidth="1"/><col min="2" max="${rows[0].length}" width="19" customWidth="1"/></cols>
      <sheetData>${content.join("")}</sheetData>
    </worksheet>`);
  }
  return zipSync(files, { level: 6 });
}
