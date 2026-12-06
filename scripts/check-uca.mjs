import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT_DIR = process.cwd();
const TARGET_ROOTS = [
  path.join(ROOT_DIR, 'packages', 'ucas'),
  path.join(ROOT_DIR, 'packages', 'capabilities'),
];

const STRICT_RULES = new Set([
  'CONSTANTS_NO_LOGIC',
  'SCHEMA_NO_LOGIC',
  'TYPES_NO_LOGIC',
  'NO_MIX_UPDATE_AND_PULSE',
  'ON_DISPOSITION_UPDATE',
  'UCA_NO_HANDLE_INNERVATED',
  'UCA_NO_DIRECT_CHROME_API',
  'UCA_NO_DIRECT_DOM',
  'UCA_NO_INSTANCE_FIELDS',
  'CAPABILITY_NO_INSTANCE_FIELDS',
  'UCA_NO_ASYNC_OR_TIMER',
  'UCA_CHILD_NON_EMPTY_BODY',
  'UCA_REACTTO_INPUTS_MISMATCH',
  'MULTI_PULSE',
  'SINGLE_RETURN',
  'MAX_BRANCH_DEPTH',
  'NO_DIRECT_CONSOLE',
  'MISSING_SUMMARY_MD',
  'MISSING_IN_MASTER_SUMMARIES',
]);

const STRICT_BRANCH_DEPTH_PREFIXES = [
  'packages/ucas/',
  'packages/capabilities/',
];

const MAX_RECOMMENDED_FILE_LINES = 1000;
const MAX_RECOMMENDED_CLASS_METHODS = 45;

const ROOT_UCA_CLASSES = new Set([
  'AppUca',
  'PageAppUca',
  'AssistantUca',
  'OffscreenAssistantUca',
]);

function collectMtsFiles(dir, acc = []) {
  if (fs.existsSync(dir)) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name !== 'node_modules' && entry.name !== 'dist') {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          collectMtsFiles(full, acc);
        } else if (entry.isFile() && entry.name.endsWith('.mts')) {
          acc.push(full);
        }
      }
    }
  }
  return acc;
}

function getLine(sourceFile, node) {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

function mergeTuples(tuples) {
  const seen = new Set();
  const out = [];
  for (const tuple of tuples) {
    const p = Math.min(tuple.p, 3);
    const u = Math.min(tuple.u, 3);
    const key = `${p},${u}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ p, u });
    }
  }
  return out;
}

function combineSeq(a, b) {
  const out = [];
  for (const ta of a) {
    for (const tb of b) {
      out.push({ p: ta.p + tb.p, u: ta.u + tb.u });
    }
  }
  return mergeTuples(out);
}

function analyzeMethodPaths(node, helperMap, visited = new Set()) {
  let result = [{ p: 0, u: 0 }];

  const runSeq = (items) => {
    let paths = [{ p: 0, u: 0 }];
    for (const item of items) {
      paths = combineSeq(paths, analyzeMethodPaths(item, helperMap, visited));
    }
    return paths;
  };

  if (node) {
    if (ts.isBlock(node)) {
      result = runSeq(node.statements);
    } else if (ts.isIfStatement(node)) {
      const cond = analyzeMethodPaths(node.expression, helperMap, visited);
      const thenP = analyzeMethodPaths(node.thenStatement, helperMap, visited);
      const elseP = node.elseStatement
        ? analyzeMethodPaths(node.elseStatement, helperMap, visited)
        : [{ p: 0, u: 0 }];
      result = combineSeq(cond, mergeTuples([...thenP, ...elseP]));
    } else if (ts.isSwitchStatement(node)) {
      const expr = analyzeMethodPaths(node.expression, helperMap, visited);
      const branchPaths = [];
      let hasDefault = false;
      for (const clause of node.caseBlock.clauses) {
        if (ts.isDefaultClause(clause)) {
          hasDefault = true;
        }
        branchPaths.push(...runSeq(clause.statements));
      }
      if (!hasDefault) {
        branchPaths.push({ p: 0, u: 0 });
      }
      result = combineSeq(expr, mergeTuples(branchPaths));
    } else if (ts.isTryStatement(node)) {
      const tryP = analyzeMethodPaths(node.tryBlock, helperMap, visited);
      const catchP = node.catchClause ? analyzeMethodPaths(node.catchClause.block, helperMap, visited) : [];
      const finallyP = node.finallyBlock ? analyzeMethodPaths(node.finallyBlock, helperMap, visited) : [{ p: 0, u: 0 }];
      result = combineSeq(mergeTuples([...tryP, ...catchP]), finallyP);
    } else if (
      ts.isForStatement(node) ||
      ts.isForOfStatement(node) ||
      ts.isForInStatement(node) ||
      ts.isWhileStatement(node) ||
      ts.isDoStatement(node)
    ) {
      const inner = analyzeMethodPaths(node.statement, helperMap, visited);
      result = mergeTuples(
        inner.map((t) => ({
          p: t.p > 0 ? Math.max(t.p, 2) : 0,
          u: t.u > 0 ? Math.max(t.u, 2) : 0,
        })),
      );
    } else if (!ts.isFunctionLike(node)) {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.expression.kind === ts.SyntaxKind.ThisKeyword
      ) {
        const methodName = node.expression.name.text;
        const argsPaths = runSeq(node.arguments);
        if (methodName === 'pulse') {
          result = combineSeq(argsPaths, [{ p: 1, u: 0 }]);
        } else if (methodName === 'updateDisposition' || methodName === 'updateDispositionBody') {
          result = combineSeq(argsPaths, [{ p: 0, u: 1 }]);
        } else if (helperMap.has(methodName) && !visited.has(methodName)) {
          const nextVisited = new Set(visited);
          nextVisited.add(methodName);
          const helperMeta = helperMap.get(methodName);
          let helperPaths = analyzeMethodPaths(helperMeta.node.body, helperMap, nextVisited);
          if (helperMeta.isOnStorage) {
            helperPaths = mergeTuples([{ p: 0, u: 0 }, ...helperPaths]);
          }
          result = combineSeq(argsPaths, helperPaths);
        } else {
          result = argsPaths;
        }
      } else {
        const children = [];
        ts.forEachChild(node, (ch) => {
          children.push(ch);
        });
        result = runSeq(children);
      }
    }
  }

  return result;
}

const STATIC_FILE_RULES = {
  'constants.mts': {
    rule: 'CONSTANTS_NO_LOGIC',
    message: 'constants.mts no debe contener funciones ni lógica (solo constantes puras).',
  },
  'schema.mts': {
    rule: 'SCHEMA_NO_LOGIC',
    message: 'schema.mts no debe contener funciones ni lógica (solo esquemas Zod estáticos).',
  },
  'types.mts': {
    rule: 'TYPES_NO_LOGIC',
    message: 'types.mts no debe contener funciones ni lógica (solo tipos derivados vía z.infer).',
  },
};

function checkStaticDefinitionFile(filePath, sourceFile, ruleConfig) {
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
        rule: ruleConfig.rule,
        message: ruleConfig.message,
      });
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return issues;
}

function countDirectReturns(body) {
  let count = 0;
  function walk(node) {
    if (node === body || (!ts.isFunctionLike(node) && !ts.isClassLike(node))) {
      if (ts.isReturnStatement(node)) {
        count += 1;
      }
      ts.forEachChild(node, walk);
    }
  }
  walk(body);
  return count;
}

function measureMethodBranching(methodNode) {
  let maxIfDepth = 0;
  let maxElseIfChain = 0;

  function countChain(ifNode) {
    let chain = 0;
    let cur = ifNode;
    while (cur.elseStatement && ts.isIfStatement(cur.elseStatement)) {
      chain += 1;
      cur = cur.elseStatement;
    }
    return chain;
  }

  function visit(node, depth) {
    if (node !== methodNode.body && ts.isFunctionLike(node)) {
      return;
    }
    if (ts.isIfStatement(node)) {
      const nextDepth = depth + 1;
      if (nextDepth > maxIfDepth) {
        maxIfDepth = nextDepth;
      }
      const chain = countChain(node);
      if (chain > maxElseIfChain) {
        maxElseIfChain = chain;
      }
      visit(node.thenStatement, nextDepth);
      if (node.elseStatement) {
        if (ts.isIfStatement(node.elseStatement)) {
          visit(node.elseStatement, depth);
        } else {
          visit(node.elseStatement, nextDepth);
        }
      }
      return;
    }
    ts.forEachChild(node, (child) => visit(child, depth));
  }

  if (methodNode.body) {
    visit(methodNode.body, 0);
  }

  return { maxIfDepth, maxElseIfChain };
}

function checkNonConstantsFile(filePath, sourceFile) {
  const issues = [];
  const rel = path.relative(ROOT_DIR, filePath);
  const isTransform = rel.includes('/transforms/') || rel.includes('demux') || rel.includes('phrase-stream');
  const isUcaSource = rel.startsWith('packages/ucas/') && !isTransform;
  const isCapabilitySource =
    rel.startsWith('packages/capabilities/') &&
    !isTransform &&
    !rel.endsWith('pipeline.mts') &&
    !rel.endsWith('facade.mts');

  function visit(node) {
    if (isUcaSource && ts.isPropertyAccessExpression(node)) {
      const exprText = node.getText(sourceFile);
      if (/^(globalThis\.|self\.|window\.)?(chrome|browser)\./.test(exprText)) {
        issues.push({
          file: rel,
          line: getLine(sourceFile, node),
          rule: 'UCA_NO_DIRECT_CHROME_API',
          message: `Acceso directo a API de navegador (${exprText}) dentro de UCA; delegar en Capability.`,
        });
      }
      if (/^(globalThis\.|self\.)?(window|document)\./.test(exprText)) {
        issues.push({
          file: rel,
          line: getLine(sourceFile, node),
          rule: 'UCA_NO_DIRECT_DOM',
          message: `Acceso directo al DOM/Window (${exprText}) dentro de UCA; delegar en Capability.`,
        });
      }
    }

    if (isUcaSource) {
      if (
        (ts.isMethodDeclaration(node) ||
          ts.isFunctionDeclaration(node) ||
          ts.isArrowFunction(node) ||
          ts.isFunctionExpression(node)) &&
        node.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.AsyncKeyword)
      ) {
        const fnName = 'name' in node && node.name ? node.name.getText(sourceFile) : '<arrow>';
        issues.push({
          file: rel,
          line: getLine(sourceFile, node),
          rule: 'UCA_NO_ASYNC_OR_TIMER',
          message: `Función asíncrona (${fnName}) dentro de UCA; delegar I/O asíncrono en Capability.`,
        });
      }
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        (node.expression.text === 'setTimeout' || node.expression.text === 'setInterval')
      ) {
        issues.push({
          file: rel,
          line: getLine(sourceFile, node),
          rule: 'UCA_NO_ASYNC_OR_TIMER',
          message: `Temporizador (${node.expression.text}) dentro de UCA; delegar en Capability.`,
        });
      }
    }

    if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) && node.body) {
      const returns = countDirectReturns(node.body);
      if (returns > 1) {
        const fnName = node.name ? node.name.getText(sourceFile) : '<anonymous>';
        issues.push({
          file: rel,
          line: getLine(sourceFile, node),
          rule: 'SINGLE_RETURN',
          message: `${fnName}() tiene ${returns} sentencias return (regla Single Return).`,
        });
      }
    }

    if (ts.isClassDeclaration(node) && node.name) {
      const className = node.name.text;
      const heritage = node.heritageClauses?.map((h) => h.getText(sourceFile)).join(' ') ?? '';
      const isUcaClass =
        isUcaSource &&
        (/\bUca\b|EngineNavigationUca|OffscreenNavigationUca|NavigationSessionUca|OffscreenNavigationSessionUca|BaseUserDataUca|AssistantUca/.test(heritage) ||
          heritage.includes('extends'));
      const isCapabilityClass = isCapabilitySource && /\bextends\b/.test(heritage);

      const helperMap = new Map();
      for (const member of node.members) {
        if (ts.isMethodDeclaration(member) && member.body && member.name) {
          const decorators = ts.canHaveDecorators(member) ? ts.getDecorators(member) ?? [] : [];
          const decNames = decorators.map((d) =>
            ts.isCallExpression(d.expression)
              ? d.expression.expression.getText(sourceFile)
              : d.expression.getText(sourceFile),
          );
          helperMap.set(member.name.getText(sourceFile), {
            node: member,
            isOnStorage: decNames.some((dn) => dn.includes('onStorageChanged')),
            isOnDisposition: decNames.some((dn) => dn.startsWith('onDisposition')),
          });
        }
      }

      for (const member of node.members) {
        if (
          ts.isPropertyDeclaration(member) &&
          member.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.StaticKeyword) &&
          member.name?.getText(sourceFile) === 'disposition' &&
          member.initializer &&
          ts.isObjectLiteralExpression(member.initializer)
        ) {
          let reactToProp = null;
          let inputsProp = null;
          let aimProp = null;
          for (const prop of member.initializer.properties) {
            if (ts.isPropertyAssignment(prop) && prop.name) {
              const pname = prop.name.getText(sourceFile);
              if (pname === 'reactTo') reactToProp = prop.initializer;
              if (pname === 'inputs') inputsProp = prop.initializer;
              if (pname === 'aim') aimProp = prop.initializer;
            }
          }

          if (isUcaClass && !ROOT_UCA_CLASSES.has(className) && aimProp && ts.isObjectLiteralExpression(aimProp)) {
            for (const ap of aimProp.properties) {
              if (ts.isPropertyAssignment(ap) && ap.name?.getText(sourceFile) === 'body') {
                let bodyExpr = ap.initializer;
                while (ts.isAsExpression(bodyExpr) || ts.isSatisfiesExpression(bodyExpr) || ts.isParenthesizedExpression(bodyExpr)) {
                  bodyExpr = bodyExpr.expression;
                }
                const isEmptyObj = ts.isObjectLiteralExpression(bodyExpr) && bodyExpr.properties.length === 0;
                if (!isEmptyObj) {
                  issues.push({
                    file: rel,
                    line: getLine(sourceFile, ap),
                    rule: 'UCA_CHILD_NON_EMPTY_BODY',
                    message: `${className} declara static disposition.aim.body no vacío (riesgo de reset por syncCatalog() en uca-core@0.1.5; usar {}).`,
                  });
                }
              }
            }
          }

          if (reactToProp && inputsProp && ts.isArrayLiteralExpression(reactToProp) && ts.isArrayLiteralExpression(inputsProp)) {
            const hasSpread =
              reactToProp.elements.some((el) => ts.isSpreadElement(el)) ||
              inputsProp.elements.some((el) => ts.isSpreadElement(el));
            if (!hasSpread) {
              const reactToSigs = reactToProp.elements.map((el) => el.getText(sourceFile));
              const inputSigs = new Set();
              for (const el of inputsProp.elements) {
                if (ts.isObjectLiteralExpression(el)) {
                  for (const p of el.properties) {
                    if (ts.isPropertyAssignment(p) && p.name?.getText(sourceFile) === 'signal') {
                      inputSigs.add(p.initializer.getText(sourceFile));
                    }
                  }
                }
              }
              for (const sig of reactToSigs) {
                if (sig !== 'DispositionSignal.UPDATED' && !inputSigs.has(sig)) {
                  issues.push({
                    file: rel,
                    line: getLine(sourceFile, reactToProp),
                    rule: 'UCA_REACTTO_INPUTS_MISMATCH',
                    message: `${className} declara ${sig} en reactTo sin handler equivalente en inputs.`,
                  });
                }
              }
            }
          }
        }

        if (
          isUcaClass &&
          ts.isPropertyDeclaration(member) &&
          !member.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.StaticKeyword)
        ) {
          const propName = member.name ? member.name.getText(sourceFile) : '<prop>';
          issues.push({
            file: rel,
            line: getLine(sourceFile, member),
            rule: 'UCA_NO_INSTANCE_FIELDS',
            message: `${className}.${propName} usa campo de instancia en UCA (usar disposition.aim.body).`,
          });
        }

        if (
          isCapabilityClass &&
          ts.isPropertyDeclaration(member) &&
          !member.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.StaticKeyword)
        ) {
          const propName = member.name ? member.name.getText(sourceFile) : '<prop>';
          issues.push({
            file: rel,
            line: getLine(sourceFile, member),
            rule: 'CAPABILITY_NO_INSTANCE_FIELDS',
            message: `${className}.${propName} usa campo de instancia en Capability (usar WeakMap de runtime o disposition.aim.body).`,
          });
        }

        if (ts.isMethodDeclaration(member) && member.body) {
          const methodName = member.name ? member.name.getText(sourceFile) : '<anonymous>';
          const meta = helperMap.get(methodName);
          if (isUcaClass && methodName === 'handleInnervated') {
            issues.push({
              file: rel,
              line: getLine(sourceFile, member),
              rule: 'UCA_NO_HANDLE_INNERVATED',
              message: `${className}.handleInnervated() está prohibido en UCAs.`,
            });
          }

          const paths = analyzeMethodPaths(member.body, helperMap);
          if (paths.some((t) => t.p > 0 && t.u > 0)) {
            issues.push({
              file: rel,
              line: getLine(sourceFile, member),
              rule: 'NO_MIX_UPDATE_AND_PULSE',
              message: `${className}.${methodName}() mezcla updateDisposition() y pulse() en la misma ruta.`,
            });
          }
          if (paths.some((t) => t.p > 1)) {
            issues.push({
              file: rel,
              line: getLine(sourceFile, member),
              rule: 'MULTI_PULSE',
              message: `${className}.${methodName}() emite múltiples pulse() en la misma ruta.`,
            });
          }
          if (meta?.isOnDisposition && paths.some((t) => t.u > 0)) {
            issues.push({
              file: rel,
              line: getLine(sourceFile, member),
              rule: 'ON_DISPOSITION_UPDATE',
              message: `${className}.${methodName}() muta disposition dentro de @onDisposition*.`,
            });
          }

          const enforceBranchDepth =
            STRICT_BRANCH_DEPTH_PREFIXES.some((prefix) => rel.startsWith(prefix)) ||
            process.argv.includes('--strict-branching');
          if ((isUcaClass || isCapabilityClass) && enforceBranchDepth) {
            const { maxIfDepth, maxElseIfChain } = measureMethodBranching(member);
            if (maxIfDepth >= 2 || maxElseIfChain >= 2) {
              issues.push({
                file: rel,
                line: getLine(sourceFile, member),
                rule: 'MAX_BRANCH_DEPTH',
                message: `${className}.${methodName}() supera el límite de ramificación (depth=${maxIfDepth}, elseIf=${maxElseIfChain}); extraer cada caso en un método helper dedicado.`,
              });
            }
          }
        }
      }
    }

    if (
      !rel.startsWith('packages/capabilities/telemetry/') &&
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === 'console' &&
      ['log', 'info', 'debug', 'warn', 'error'].includes(node.expression.name.text)
    ) {
      issues.push({
        file: rel,
        line: getLine(sourceFile, node),
        rule: 'NO_DIRECT_CONSOLE',
        message: `Llamada directa a console.${node.expression.name.text}() fuera de @nhiko/capability-telemetry; emitir señal observable para Telemetry.`,
      });
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return issues;
}

function checkSummaryCoverage() {
  const issues = [];
  const masterPath = path.join(ROOT_DIR, 'SUMMARIES.md');
  const masterText = fs.existsSync(masterPath) ? fs.readFileSync(masterPath, 'utf8') : '';

  for (const kind of ['capabilities', 'ucas']) {
    const kindDir = path.join(ROOT_DIR, 'packages', kind);
    if (fs.existsSync(kindDir)) {
      for (const entry of fs.readdirSync(kindDir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          const relDir = `packages/${kind}/${entry.name}`;
          const summaryFile = path.join(kindDir, entry.name, 'SUMMARY.md');
          if (!fs.existsSync(summaryFile)) {
            issues.push({
              file: relDir,
              line: 1,
              rule: 'MISSING_SUMMARY_MD',
              message: `Falta ${relDir}/SUMMARY.md.`,
            });
          }
          if (!masterText.includes(relDir)) {
            issues.push({
              file: 'SUMMARIES.md',
              line: 1,
              rule: 'MISSING_IN_MASTER_SUMMARIES',
              message: `${relDir} no está enlazado en SUMMARIES.md.`,
            });
          }
        }
      }
    }
  }
  return issues;
}

const auditMinimalismMode =
  process.argv.includes('--audit-minimalism') || process.argv.includes('--strict-minimalism');
const strictMinimalismMode = process.argv.includes('--strict-minimalism');

function checkMinimalism(filePath, content, sourceFile) {
  const issues = [];
  const rel = path.relative(ROOT_DIR, filePath);
  const lineCount = content.split('\n').length;
  if (lineCount > MAX_RECOMMENDED_FILE_LINES) {
    issues.push({
      file: rel,
      line: 1,
      rule: 'NO_OVERENGINEERING_FILE_LINES',
      message: `${rel} tiene ${lineCount} líneas (máximo recomendado: ${MAX_RECOMMENDED_FILE_LINES}); evaluar descomposición o eliminación de lógica residual.`,
    });
  }
  function visit(node) {
    if (ts.isClassDeclaration(node)) {
      const className = node.name?.text ?? '(anonymous)';
      const methods = node.members.filter((m) => ts.isMethodDeclaration(m));
      if (methods.length > MAX_RECOMMENDED_CLASS_METHODS) {
        issues.push({
          file: rel,
          line: getLine(sourceFile, node),
          rule: 'NO_OVERENGINEERING_METHOD_COUNT',
          message: `${className} declara ${methods.length} métodos (máximo recomendado: ${MAX_RECOMMENDED_CLASS_METHODS}); revisar NO_OVERENGINEERING.`,
        });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return issues;
}

const files = TARGET_ROOTS.flatMap((root) => collectMtsFiles(root));
const allIssues = [];
const minimalismIssues = [];

for (const filePath of files) {
  const content = fs.readFileSync(filePath, 'utf8');
  const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.ES2022, true);
  const staticRule = STATIC_FILE_RULES[path.basename(filePath)];
  if (staticRule) {
    allIssues.push(...checkStaticDefinitionFile(filePath, sourceFile, staticRule));
  } else {
    allIssues.push(...checkNonConstantsFile(filePath, sourceFile));
  }
  if (auditMinimalismMode) {
    minimalismIssues.push(...checkMinimalism(filePath, content, sourceFile));
  }
}
allIssues.push(...checkSummaryCoverage());

const strictIssues = allIssues.filter((issue) => STRICT_RULES.has(issue.rule));
const advisoryIssues = allIssues.filter((issue) => !STRICT_RULES.has(issue.rule));
const strictMode = process.argv.includes('--strict');
const strictAllMode = process.argv.includes('--strict-all');
const auditMode = process.argv.includes('--audit');

if (strictIssues.length === 0) {
  console.log(
    `✅ UCA Check: ${files.length} archivos .mts validados sin infracciones estrictas (avisos deuda previa: ${advisoryIssues.length}).`,
  );
} else {
  console.log(`❌ UCA Check: ${strictIssues.length} infracción(es) estrictas en ${files.length} archivos .mts:\n`);
  for (const issue of strictIssues) {
    console.log(`- [${issue.rule}] ${issue.file}:${issue.line} -> ${issue.message}`);
  }
  if (strictMode || strictAllMode) {
    process.exitCode = 1;
  }
}

if ((auditMode || strictAllMode) && advisoryIssues.length > 0) {
  console.log(`\n⚠️ UCA Audit Warnings (${advisoryIssues.length}):`);
  for (const issue of advisoryIssues) {
    console.log(`- [${issue.rule}] ${issue.file}:${issue.line} -> ${issue.message}`);
  }
  if (strictAllMode) {
    process.exitCode = 1;
  }
}

if (auditMinimalismMode) {
  if (minimalismIssues.length === 0) {
    console.log(
      `✅ Minimalism Check: 0 avisos (<= ${MAX_RECOMMENDED_FILE_LINES} líneas/archivo, <= ${MAX_RECOMMENDED_CLASS_METHODS} métodos/clase).`,
    );
  } else {
    console.log(`\n📐 Minimalism Audit (${minimalismIssues.length} aviso(s)):`);
    for (const issue of minimalismIssues) {
      console.log(`- [${issue.rule}] ${issue.file}:${issue.line} -> ${issue.message}`);
    }
    if (strictMinimalismMode) {
      process.exitCode = 1;
    }
  }
}
