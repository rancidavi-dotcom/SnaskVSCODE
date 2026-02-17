import * as vscode from "vscode";
import { execFile } from "node:child_process";
import * as path from "node:path";

type SnaskError = {
  file: string;
  line: number;
  column: number;
  message: string;
};

function getSnaskPath(): string {
  return vscode.workspace.getConfiguration("snask").get<string>("path", "snask");
}

function runSnask(args: string[], cwd: string | undefined): Promise<{ stdout: string; stderr: string; code: number }> {
  const snaskPath = getSnaskPath();
  return new Promise((resolve) => {
    execFile(snaskPath, args, { cwd }, (error, stdout, stderr) => {
      const anyErr = error as (NodeJS.ErrnoException & { code?: number }) | null;
      const code = typeof anyErr?.code === "number" ? anyErr.code : 0;
      resolve({ stdout: String(stdout ?? ""), stderr: String(stderr ?? ""), code });
    });
  });
}

function parseSnaskErrors(output: string, fallbackFile: string): SnaskError[] {
  const errors: SnaskError[] = [];

  // Exemplo:
  // Erro durante a compilação: Erro no parser: Esperada expressão, mas encontrado '=' na linha 60, coluna 12
  const parserRe = /Erro durante a compila(?:ç|\\u00e7)(?:ã|\\u00e3)o:.*?na linha (\d+), coluna (\d+)/g;
  const lineColMatches = [...output.matchAll(parserRe)];
  if (lineColMatches.length > 0) {
    const msg = output.trim();
    for (const m of lineColMatches) {
      errors.push({
        file: fallbackFile,
        line: Number(m[1]),
        column: Number(m[2]),
        message: msg,
      });
    }
  }

  // Semântica:
  // Análise semântica encontrou erros:
  // - 'x' é imutável...
  if (output.includes("Análise semântica encontrou erros:")) {
    const lines = output.split(/\r?\n/).map((l) => l.trimEnd());
    for (const l of lines) {
      if (l.startsWith("- ")) {
        errors.push({
          file: fallbackFile,
          line: 1,
          column: 1,
          message: l.slice(2),
        });
      }
    }
  }

  return errors;
}

function toUriForFile(filePath: string): vscode.Uri {
  return vscode.Uri.file(path.resolve(filePath));
}

async function buildFile(doc: vscode.TextDocument, diagnostics: vscode.DiagnosticCollection): Promise<boolean> {
  if (doc.languageId !== "snask") return true;
  if (doc.isUntitled) {
    vscode.window.showErrorMessage("Snask: salve o arquivo antes de compilar.");
    return false;
  }

  const workspaceFolder = vscode.workspace.getWorkspaceFolder(doc.uri);
  const cwd = workspaceFolder?.uri.fsPath;
  const rel = workspaceFolder ? path.relative(workspaceFolder.uri.fsPath, doc.uri.fsPath) : doc.uri.fsPath;

  diagnostics.delete(doc.uri);

  const res = await runSnask(["build", rel], cwd);
  const combined = (res.stdout + "\n" + res.stderr).trim();
  if (res.code === 0 && combined.includes("Compilação LLVM concluída com sucesso.")) {
    vscode.window.setStatusBarMessage("Snask: build OK", 2500);
    return true;
  }

  const errs = parseSnaskErrors(combined || res.stderr || res.stdout, doc.uri.fsPath);
  if (errs.length === 0) {
    vscode.window.showErrorMessage("Snask: build falhou. Veja o Output.");
  }

  const ds: vscode.Diagnostic[] = errs.map((e) => {
    const range = new vscode.Range(
      Math.max(0, e.line - 1),
      Math.max(0, e.column - 1),
      Math.max(0, e.line - 1),
      Math.max(0, e.column - 1) + 1
    );
    return new vscode.Diagnostic(range, e.message, vscode.DiagnosticSeverity.Error);
  });
  diagnostics.set(doc.uri, ds);

  const channel = vscode.window.createOutputChannel("Snask");
  channel.appendLine(combined);
  channel.show(true);
  return false;
}

async function runFile(doc: vscode.TextDocument): Promise<void> {
  if (doc.languageId !== "snask") return;
  if (doc.isUntitled) {
    vscode.window.showErrorMessage("Snask: salve o arquivo antes de rodar.");
    return;
  }
  const workspaceFolder = vscode.workspace.getWorkspaceFolder(doc.uri);
  const cwd = workspaceFolder?.uri.fsPath;
  const rel = workspaceFolder ? path.relative(workspaceFolder.uri.fsPath, doc.uri.fsPath) : doc.uri.fsPath;

  const terminal = vscode.window.createTerminal({ name: "Snask", cwd });
  terminal.show(true);
  terminal.sendText(`${getSnaskPath()} run "${rel}"`);
}

export function activate(context: vscode.ExtensionContext) {
  const diagnostics = vscode.languages.createDiagnosticCollection("snask");
  context.subscriptions.push(diagnostics);

  context.subscriptions.push(
    vscode.commands.registerCommand("snask.build", async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      await editor.document.save();
      await buildFile(editor.document, diagnostics);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("snask.run", async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      await editor.document.save();
      runFile(editor.document);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("snask.setup", async () => {
      const workspaceFolder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      const terminal = vscode.window.createTerminal({ name: "Snask Setup", cwd: workspaceFolder });
      terminal.show(true);
      terminal.sendText(`${getSnaskPath()} setup`);
    })
  );

  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument(async (doc) => {
      const auto = vscode.workspace.getConfiguration("snask").get<boolean>("autoBuildOnSave", true);
      if (!auto) return;
      await buildFile(doc, diagnostics);
    })
  );
}

export function deactivate() {}

