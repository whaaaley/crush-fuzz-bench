// The register machine's label lattice, rule table and injected bugs, ported from QuickChick/TestingNoninterference's register/ (MIT), Labels.hs, Rules.hs and Mutate.hs.

export const labels = ['L', 'M1', 'M2', 'H'] as const
export type Label = (typeof labels)[number]

// The four-point diamond: L below both middles, both middles below H, the middles incomparable.
export const flowsTo = (a: Label, b: Label): boolean => a === b || a === 'L' || b === 'H'

// A label comparison as a value, 1 where the first flows to the second, as Labels.hs's flows gives it.
export const flows = (a: Label, b: Label): number => (flowsTo(a, b) ? 1 : 0)

export const lub = (a: Label, b: Label): Label => {
  if (a === b) return a
  if (a === 'L') return b
  if (b === 'L') return a
  return 'H'
}

export const meet = (a: Label, b: Label): Label => {
  if (a === b) return a
  if (a === 'H') return b
  if (b === 'H') return a
  return 'L'
}

export const labelsBelow = (label: Label): Label[] => labels.filter((each) => flowsTo(each, label))

// A label expression over the rule's inputs, Lab1 to Lab5 by their index and the pc's label, as Rules.hs reads them.
export type Expr = { kind: 'bot' } | { kind: 'pc' } | { kind: 'lab'; index: number } | { kind: 'join'; left: Expr; right: Expr }
export type Cond = { kind: 'true' } | { kind: 'le'; left: Expr; right: Expr } | { kind: 'and'; left: Cond; right: Cond }

// A rule allows a step when its check holds, labels the result, and labels the next pc.
export type Rule = { allow: Cond; result: Expr | null; pc: Expr }

export const kinds = ['PUT', 'MOV', 'LOAD', 'STORE', 'BINOP', 'NOOP', 'JUMP', 'BNZ', 'BCALL', 'BRET', 'PUTLAB', 'LAB', 'PCLAB', 'ALLOC', 'WRITE', 'UPGRADE', 'PSETOFF', 'PGETOFF', 'MSIZE', 'MLAB'] as const
export type Kind = (typeof kinds)[number]
export type Table = Record<Kind, Rule>

type Inputs = { labs: Label[]; pc: Label }

const evalExpr = (inputs: Inputs, expr: Expr): Label => {
  if (expr.kind === 'bot') return 'L'
  if (expr.kind === 'join') return lub(evalExpr(inputs, expr.left), evalExpr(inputs, expr.right))
  if (expr.kind === 'pc') return inputs.pc
  const label = inputs.labs[expr.index]
  if (!label) throw new Error(`Lab${expr.index + 1} read past the labels its rule was given`)
  return label
}

const evalCond = (inputs: Inputs, cond: Cond): boolean => {
  if (cond.kind === 'true') return true
  if (cond.kind === 'and') return evalCond(inputs, cond.left) && evalCond(inputs, cond.right)
  return flowsTo(evalExpr(inputs, cond.left), evalExpr(inputs, cond.right))
}

// What a rule gives for its inputs: the result and pc labels, or undefined where its check refuses the step.
export const applyRule = (table: Table, kind: Kind, labs: Label[], pc: Label): { result: Label | null; pc: Label } | undefined => {
  const rule = table[kind]
  const inputs = { labs, pc }
  if (!evalCond(inputs, rule.allow)) return undefined
  return { result: rule.result ? evalExpr(inputs, rule.result) : null, pc: evalExpr(inputs, rule.pc) }
}

// The rule table's own notation, parsed as Rules.hs parses it.
const labNames = ['Lab1', 'Lab2', 'Lab3', 'Lab4', 'Lab5']

// Parentheses only group, so the parser skips them and reads each operator's operands in order.
const parseExpr = (words: string[]): Expr => {
  const word = words.shift()
  if (word === '(' || word === ')') return parseExpr(words)
  if (word === 'BOT') return { kind: 'bot' }
  if (word === 'LabPC') return { kind: 'pc' }
  if (word === 'JOIN') return { kind: 'join', left: parseExpr(words), right: parseExpr(words) }
  return { kind: 'lab', index: labNames.findIndex((name) => name === word) }
}

const parseCond = (words: string[]): Cond => {
  const word = words.shift()
  if (word === '(' || word === ')') return parseCond(words)
  if (word === 'TRUE') return { kind: 'true' }
  if (word === 'AND') return { kind: 'and', left: parseCond(words), right: parseCond(words) }
  return { kind: 'le', left: parseExpr(words), right: parseExpr(words) }
}

// A rule reads `<kind> ::= << <check> , <result> , <pc> >>`, its result `__` where the instruction writes no value.
const parseRule = (line: string): [Kind, Rule] => {
  const [kind, , , ...words] = line.split(/\s+/)
  const allow = parseCond(words)
  words.splice(0, words.indexOf(',') + 1)
  const isResultEmpty = words[0] === '__'
  const result = isResultEmpty ? null : parseExpr(words)
  words.splice(0, words.indexOf(',') + 1)
  return [kind as Kind, { allow, result, pc: parseExpr(words) }]
}

// The correct rule table, as Rules.hs's defaultTable writes it.
export const defaultTable: Table = Object.fromEntries(
  [
    'PUT     ::=  << TRUE , BOT , LabPC >>',
    'MOV     ::=  << TRUE , Lab1 , LabPC >>',
    'LOAD    ::=  << TRUE , Lab3 , JOIN LabPC ( JOIN Lab1 Lab2 ) >>',
    'STORE   ::=  << LE ( JOIN Lab1 LabPC ) Lab2 , Lab3 , LabPC >>',
    'BINOP   ::=  << TRUE , JOIN Lab1 Lab2 , LabPC >>',
    'NOOP    ::=  << TRUE , __ , LabPC >>',
    'JUMP    ::=  << TRUE , __ , JOIN LabPC Lab1 >>',
    'BNZ     ::=  << TRUE , __ , JOIN Lab1 LabPC >>',
    'BCALL   ::=  << TRUE , JOIN Lab2 LabPC , JOIN Lab1 LabPC >>',
    'BRET    ::=  << LE ( JOIN Lab1 LabPC ) ( JOIN Lab2 Lab3 ) , Lab2 , Lab3 >>',
    'PUTLAB  ::=  << TRUE , BOT , LabPC >>',
    'LAB     ::=  << TRUE , BOT , LabPC >>',
    'PCLAB   ::=  << TRUE , BOT , LabPC >>',
    'ALLOC   ::=  << TRUE , JOIN Lab1 Lab2 , LabPC >>',
    'WRITE   ::=  << LE ( JOIN ( JOIN LabPC Lab1 ) Lab3 ) ( JOIN Lab2 Lab4 ) , Lab4 , LabPC >>',
    'UPGRADE  ::=  << AND ( LE Lab3 ( JOIN Lab4 Lab2 ) ) ( LE ( JOIN ( JOIN LabPC Lab5 ) Lab1 ) Lab2 ) , Lab4 , LabPC >>',
    'PSETOFF ::=  << TRUE , JOIN Lab1 Lab2 , LabPC >>',
    'PGETOFF ::=  << TRUE , Lab1 , LabPC >>',
    'MSIZE   ::=  << TRUE , Lab2 , JOIN LabPC Lab1 >>',
    'MLAB    ::=  << TRUE , Lab1 , LabPC >>',
  ].map(parseRule),
) as Table

// Mutate.hs's systematic mutations: drop one label from a check's left side, from a result, or from the pc, the pc's own label moving to the result.
const breakExpr = (expr: Expr): Expr[] => {
  if (expr.kind === 'bot') return []
  if (expr.kind === 'join') return [...breakExpr(expr.left), ...breakExpr(expr.right)]
  return [expr]
}

// Joined onto BOT, which every label joins to itself, so an empty list gives BOT.
const joinExprs = (exprs: Expr[]): Expr => exprs.reduce<Expr>((left, right) => ({ kind: 'join', left, right }), { kind: 'bot' })

const breakCond = (cond: Cond): Cond[] => {
  if (cond.kind === 'true') return []
  if (cond.kind === 'le') return breakExpr(cond.left).map((left) => ({ kind: cond.kind, left, right: cond.right }))
  return [...breakCond(cond.left), ...breakCond(cond.right)]
}

// Conjoined onto TRUE, which every check keeps as it is, so an empty list gives TRUE.
const andConds = (conds: Cond[]): Cond => conds.reduce<Cond>((left, right) => ({ kind: 'and', left, right }), { kind: 'true' })

// Each list with one item left out, in order.
const dropEach = <T>(items: T[]): T[][] => items.map((_, index) => items.filter((__, other) => other !== index))

// Each label but the pc's, paired with the rest, as Mutate.hs's dropEachButNotPC moves one label from the pc to the result.
const dropEachButNotPC = (exprs: Expr[]): [Expr, Expr[]][] => exprs.flatMap((expr, index) => (expr.kind === 'pc' ? [] : [[expr, exprs.filter((_, other) => other !== index)] as [Expr, Expr[]]]))

const mutatePC = (result: Expr | null, pc: Expr): { result: Expr | null; pc: Expr }[] => {
  const parts = breakExpr(pc)
  if (result) return dropEachButNotPC(parts).map(([moved, rest]) => ({ result: { kind: 'join', left: result, right: moved }, pc: joinExprs(rest) }))
  return dropEach(parts).map((rest) => ({ result: null, pc: joinExprs(rest) }))
}

const mutateRule = (rule: Rule): Rule[] => {
  const conds = breakCond(rule.allow)
  const results = rule.result ? breakExpr(rule.result) : []
  // oxlint-disable no-map-spread -- each mutation is a new rule beside the table's own, which the correct table must keep unchanged
  return [
    ...dropEach(conds).map((kept) => ({ ...rule, allow: andConds(kept) })),
    ...dropEach(results).map((kept) => ({ ...rule, result: joinExprs(kept) })),
    ...mutatePC(rule.result, rule.pc).map(({ result, pc }) => ({ ...rule, result, pc })),
  ]
  // oxlint-enable no-map-spread
}

// Every injected bug: the correct table with one rule replaced by one of its mutations, in Mutate.hs's order over the kinds.
export type Bug = { kind: Kind; index: number; table: Table }
export const bugsOf = (table: Table): Bug[] => [...kinds].sort().flatMap((kind) => mutateRule(table[kind]).map((rule, index) => ({ kind, index, table: { ...table, [kind]: rule } })))
