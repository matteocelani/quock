// Joins the parts of a large import: the engine's memory cannot hold every device's frames in one document.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { createRequire } = require("node:module");
const { pathToFileURL } = require("node:url");

// The libraries come from the installed `openpencil` itself, so they match the format it writes and add no package.
async function loadOpenPencil() {
  try {
    const cli = createRequire(
      fs.realpathSync(
        execFileSync("which", ["openpencil"], { encoding: "utf8" }).trim(),
      ),
    );
    const io = cli.resolve("@open-pencil/core/io");
    const transfer = createRequire(io).resolve(
      "@open-pencil/scene-graph/transfer",
    );
    return await Promise.all(
      [io, transfer].map((file) => import(pathToFileURL(file).href)),
    );
  } catch (error) {
    throw new Error(
      "A full build joins its parts with the OpenPencil CLI's own modules, which were not found: run `npm install -g @open-pencil/cli`",
      { cause: error },
    );
  }
}

// Moves every group on the later parts' boards onto the first part's board, in order, and writes `out`.
async function joinFigs(openPencil, files, out) {
  const [
    { IORegistry, BUILTIN_IO_FORMATS },
    { prepareGraphTransfer, applyGraphTransfer },
  ] = openPencil;
  const io = new IORegistry(BUILTIN_IO_FORMATS);
  const read = async (file) => {
    const { graph } = await io.readDocument({
      name: path.basename(file),
      data: new Uint8Array(fs.readFileSync(file)),
    });
    const board = graph
      .getPages()
      .flatMap((page) => graph.getChildren(page.id))
      .find((node) => node.name === "Board");
    if (!board) throw new Error(`No board in ${file}`);
    return { graph, board };
  };
  const target = await read(files[0]);
  for (const file of files.slice(1)) {
    const source = await read(file);
    applyGraphTransfer(
      target.graph,
      prepareGraphTransfer({
        source: source.graph,
        rootIds: source.board.childIds,
        dependencyPageIds: [],
        target: target.graph,
        parentId: target.board.id,
      }),
    );
  }
  const { data } = await io.writeDocument("fig", target.graph);
  fs.writeFileSync(out, data);
}

module.exports = { joinFigs, loadOpenPencil };
