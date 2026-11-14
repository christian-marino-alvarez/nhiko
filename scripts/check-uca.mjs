import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT_DIR = process.cwd();
const TARGET_ROOTS = [
  path.join(ROOT_DIR, 'packages', 'ucas'),
  path.join(ROOT_DIR, 'packages', 'capabilities'),
];

function collectMtsFiles(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectMtsFiles(full, acc);
    } else if (entry.isFile() && entry.name.endsWith('.mts')) {
      acc.push(full);
    }
  }
  return acc;
}

function getLine(sourceFile, node) {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

function checkConstantsFile(filePath, sourceFile) {
  const issues = [];
  function visit(node) {
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isArrowFunction(node) ||
      ts.isFunctionExpression(node)
    ) {
      issues.push({
        file: path.relative(ROOT_DIR, filePath),
        line: getLine(sourceFile, node),
        rule: 'CONSTANTS_NO_LOGIC',
        message: 'constants.mts no debe contener funciones ni lógica (solo constantes puras).',
      });
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return issues;
}

function isThisCall(node, methodName) {
  return (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.expression.kind === ts.SyntaxKind.ThisKeyword &&
    node.expression.name.text === methodName
  );
}

function checkMethodBody(filePath, sourceFile, className, methodNode) {
  const issues = [];
  const methodName = methodNode.name ? methodNode.name.getText(sourceFile) : '<anonymous>';
  let pulseCount = 0;
  let updateDispositionCount = 0;

  function visit(node) {
    if (isThisCall(node, 'pulse')) {
      pulseCount += 1;
    } else if (isThisCall(node, 'updateDisposition')) {
      updateDispositionCount += 1;
    }
    ts.forEachChild(node, visit);
  }

  if (methodNode.body) {
    visit(methodNode.body);
  }

  if (pulseCount > 0 && updateDispositionCount > 0) {
    issues.push({
      file: path.relative(ROOT_DIR, filePath),
      line: getLine(sourceFile, methodNode),
      rule: 'NO_MIX_UPDATE_AND_PULSE',
      message: `${className}.${methodName}() mezcla updateDisposition() (${updateDispositionCount}) y pulse() (${pulseCount}).`,
    });
  }

  return issues;
}

function checkClassMethods(filePath, sourceFile) {
  const issues = [];
  function visit(node) {
    if (ts.isClassDeclaration(node) && node.name) {
      const className = node.name.text;
      for (const member of node.members) {
        if (ts.isMethodDeclaration(member) && member.body) {
          issues.push(...checkMethodBody(filePath, sourceFile, className, member));
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return issues;
}

const files = TARGET_ROOTS.flatMap((root) => collectMtsFiles(root));
const allIssues = [];

for (const filePath of files) {
  const content = fs.readFileSync(filePath, 'utf8');
  const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.ES2022, true);
  if (path.basename(filePath) === 'constants.mts') {
    allIssues.push(...checkConstantsFile(filePath, sourceFile));
  } else {
    allIssues.push(...checkClassMethods(filePath, sourceFile));
  }
}

if (allIssues.length === 0) {
  console.log(`✅ UCA Check: ${files.length} archivos .mts validados sin infracciones.`);
} else {
  console.log(`⚠️ UCA Check: ${allIssues.length} hallazgo(s) en ${files.length} archivos .mts:\n`);
  for (const issue of allIssues) {
    console.log(`- [${issue.rule}] ${issue.file}:${issue.line} -> ${issue.message}`);
  }
  if (process.argv.includes('--strict')) {
    process.exitCode = 1;
  }
}
