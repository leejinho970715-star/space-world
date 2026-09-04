import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { extname, join, relative } from "node:path";

const outputDirectory = join(process.cwd(), "dist", "client");
const prerenderDirectory = join(
  process.cwd(),
  "dist",
  "server",
  "prerendered-routes",
);

async function filesIn(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await filesIn(path)));
    else files.push(path);
  }

  return files;
}

// Vinext writes route documents next to its Worker bundle. Vercel's static
// runtime serves dist/client, so copy every prerendered route into that output.
for (const file of await filesIn(prerenderDirectory)) {
  const destination = join(
    outputDirectory,
    relative(prerenderDirectory, file),
  );
  await mkdir(join(destination, ".."), { recursive: true });
  await copyFile(file, destination);
}

// Provide directory-style route entrypoints so direct visits and refreshes work.
for (const file of await filesIn(outputDirectory)) {
  if (
    extname(file) !== ".html" ||
    file.endsWith("index.html") ||
    file.endsWith("404.html")
  ) {
    continue;
  }

  const route = relative(outputDirectory, file).replace(/\.html$/, "");
  const routeDirectory = join(outputDirectory, route);
  await mkdir(routeDirectory, { recursive: true });
  await writeFile(join(routeDirectory, "index.html"), await readFile(file));
}

await copyFile(
  join(outputDirectory, "index.html"),
  join(outputDirectory, "404.html"),
);
