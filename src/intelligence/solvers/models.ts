import {
  labelled,
  matricesIn,
  NUM,
  numbersIn,
  show,
  toNumber,
  vectorsIn,
  type Solver,
} from './numbers';

const number = (name: string, value: number, explanation: string, used: readonly number[]) => ({
  name,
  result: { kind: 'number', value } as const,
  explanation,
  used,
});

/** Evaluates y = 2x + 3 (or y = 5 + 2x) at a given x. */
export const linearPrediction: Solver = ({ text }) => {
  const x = labelled(text, 'x');
  if (!x) return null;
  const match = new RegExp(
    String.raw`(?:y|ŷ|y_hat|price|score|sales|output)\s*=\s*(?:(${NUM})\s*[*×·]?\s*x\s*(?:([+-])\s*([\d.]*\d))?|(${NUM})\s*([+-])\s*([\d.]*\d)?\s*[*×·]?\s*x)(?![\w²^*])`,
    'i',
  ).exec(text);
  if (!match) return null;
  const sign = (s: string | undefined) => (s === '-' ? -1 : 1);
  const slope = match[1] ? toNumber(match[1]) : sign(match[5]) * Number(match[6] ?? 1);
  const intercept = match[1] ? sign(match[2]) * Number(match[3] ?? 0) : toNumber(match[4] ?? '0');
  const value = slope * x.raw + intercept;
  return number(
    'Linear prediction',
    value,
    `y = ${show(slope)} × ${show(x.raw)} + ${show(intercept)} = ${show(value)}.`,
    [x.raw, slope, intercept, Math.abs(slope), Math.abs(intercept)],
  );
};

/** Slope of the line through two points. */
export const slope: Solver = ({ text, ask }) => {
  if (!/\bslope\b/i.test(ask)) return null;
  const points = vectorsIn(text).filter((p) => p.length === 2);
  const [[x1 = 0, y1 = 0] = [], [x2 = 0, y2 = 0] = []] = points;
  if (points.length !== 2 || x1 === x2) return null;
  const value = (y2 - y1) / (x2 - x1);
  return number(
    'Slope',
    value,
    `Slope = (y₂ − y₁) / (x₂ − x₁) = (${y2} − ${y1}) / (${x2} − ${x1}) = ${show(value)}.`,
    points.flat(),
  );
};

/** One update: w ← w − learning rate × gradient. */
export const gradientStep: Solver = ({ text }) => {
  if (!/gradient/i.test(text) || /momentum|adam|rmsprop|regulari[sz]/i.test(text)) return null;
  const rate = labelled(
    text,
    'learning rate(?:\\s*\\(?(?:α|η|lr|alpha|eta)\\)?)?|α|η|lr|alpha|eta',
  );
  const gradient = labelled(
    text,
    "gradient(?: of the loss)?(?: at (?:this|that) point)?|dw|dl/dw|∂l/∂w|f'\\(w\\)",
  );
  const weight = labelled(
    text,
    '(?:current |initial |old )?(?:weight|parameter)(?: value)?(?: \\(?[wθ]\\)?)?|w|θ|theta',
  );
  if (!rate || !gradient || !weight) return null;
  const value = weight.raw - rate.raw * gradient.raw;
  return number(
    'Gradient descent',
    value,
    `New weight = old weight − learning rate × gradient = ${show(weight.raw)} − ${show(rate.raw)} × ${show(gradient.raw)} = ${show(value)}.`,
    [rate.raw, gradient.raw, weight.raw],
  );
};

export const activations: Solver = ({ text, ask }) => {
  const at =
    /\b(relu|sigmoid|tanh)\b[^.?]*?(?:\(|input(?: value)?(?: of| is|=)?|for|x\s*=|at)\s*(-?\d+(?:\.\d+)?)/i.exec(
      text,
    );
  if (
    !at ||
    /leaky|derivative|gradient/i.test(text) ||
    !/output|value|result|what is|compute|calculate/i.test(ask)
  ) {
    return null;
  }
  const x = Number(at[2]);
  switch (at[1]?.toLowerCase()) {
    case 'relu':
      return number(
        'ReLU',
        Math.max(0, x),
        `ReLU(x) = max(0, x), so ReLU(${x}) = ${Math.max(0, x)}.`,
        [x],
      );
    case 'tanh':
      return number('Tanh', Math.tanh(x), `tanh(${x}) = ${show(Math.tanh(x))}.`, [x]);
    default: {
      const value = 1 / (1 + Math.exp(-x));
      return number(
        'Sigmoid',
        value,
        `Sigmoid(x) = 1 / (1 + e^−x), so sigmoid(${x}) = ${show(value)}.`,
        [x],
      );
    }
  }
};

/** Output width of a convolution: (n − f + 2p) / s + 1, rounded down. */
export const convolutionSize: Solver = ({ text, ask }) => {
  if (
    !/\b(?:filter|kernel|convolution\w*)\b/i.test(text) ||
    !/size|dimension|shape|width/i.test(ask)
  )
    return null;
  const squares = [...text.matchAll(/(\d+)\s*[x×]\s*(\d+)/gi)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);
  const [[n = 0, n2] = [], [f = 0, f2] = []] = squares;
  if (squares.length !== 2 || n !== n2 || f !== f2 || f > n) return null;
  const given = (label: string) =>
    labelled(text, label)?.raw ??
    Number(
      new RegExp(String.raw`(?:${label}\s+|(?=\d+\s+(?:pixels? of )?${label}))(\d+)`, 'i').exec(
        text,
      )?.[1] ?? NaN,
    );
  const s = given('stride');
  const p = /\bno padding|without padding|valid padding/i.test(text) ? 0 : given('padding');
  if (Number.isNaN(s) || Number.isNaN(p) || s <= 0) return null;
  const size = Math.floor((n - f + 2 * p) / s) + 1;
  return {
    name: 'Convolution output size',
    result: { kind: 'shape', value: [size, size] },
    explanation: `Output size = (n − f + 2p) / s + 1 = (${n} − ${f} + 2×${p}) / ${s} + 1 = ${size}, so ${size} × ${size}.`,
    used: [n, f, s, p],
  };
};

export const vectors: Solver = ({ text, ask }) => {
  if (matricesIn(text).length > 0) return null;
  const found = vectorsIn(text);
  const [a = [], b = []] = found;
  const used = found.flat();
  const dot = a.reduce((sum, n, i) => sum + n * (b[i] ?? 0), 0);
  const norm = (v: readonly number[]) => Math.hypot(...v);
  const isPair = found.length === 2 && a.length === b.length;
  if (/dot product|inner product/i.test(ask) && isPair) {
    return number(
      'Dot product',
      dot,
      `${a.map((n, i) => `${n}×${b[i]}`).join(' + ')} = ${show(dot)}.`,
      used,
    );
  }
  if (/cosine similarity/i.test(ask) && isPair && norm(a) * norm(b) > 0) {
    const value = dot / (norm(a) * norm(b));
    return number(
      'Cosine similarity',
      value,
      `a·b / (|a| |b|) = ${show(dot)} / (${show(norm(a))} × ${show(norm(b))}) = ${show(value)}.`,
      used,
    );
  }
  if (/euclidean distance/i.test(ask) && isPair) {
    const value = norm(a.map((n, i) => n - (b[i] ?? 0)));
    return number(
      'Euclidean distance',
      value,
      `√(${a.map((n, i) => `(${n} − ${b[i]})²`).join(' + ')}) = ${show(value)}.`,
      used,
    );
  }
  if (/magnitude|length|\bnorm\b|l2/i.test(ask) && found.length === 1 && !/l1/i.test(ask)) {
    return number(
      'Magnitude',
      norm(a),
      `√(${a.map((n) => `${n}²`).join(' + ')}) = ${show(norm(a))}.`,
      used,
    );
  }
  if (/\bsum\b|\+|\badd/i.test(ask) && isPair) {
    const value = a.map((n, i) => n + (b[i] ?? 0));
    return {
      name: 'Vector sum',
      result: { kind: 'list', value },
      explanation: `Add matching elements: [${value.map(show).join(', ')}].`,
      used,
    };
  }
  return null;
};

export const matrices: Solver = ({ text, ask }) => {
  const found = matricesIn(text);
  const [a = [], b = []] = found;
  const used = found.flat(2);
  if (/determinant/i.test(ask) && found.length === 1 && a.length === 2 && a[0]?.length === 2) {
    const [[p = 0, q = 0] = [], [r = 0, s = 0] = []] = a;
    return number(
      'Determinant',
      p * s - q * r,
      `ad − bc = ${p}×${s} − ${q}×${r} = ${show(p * s - q * r)}.`,
      used,
    );
  }
  if (/\btrace\b/i.test(ask) && found.length === 1 && a.length === a[0]?.length) {
    const diagonal = a.map((row, i) => row[i] ?? 0);
    const value = diagonal.reduce((x, y) => x + y, 0);
    return number(
      'Trace',
      value,
      `Sum of the diagonal: ${diagonal.join(' + ')} = ${show(value)}.`,
      used,
    );
  }
  const list = (name: string, m: readonly (readonly number[])[], how: string) => ({
    name,
    result: { kind: 'list', value: m.flat() } as const,
    explanation: `${how}: [${m.map((r) => `[${r.map(show).join(', ')}]`).join(', ')}].`,
    used,
  });
  if (/transpose/i.test(ask) && found.length === 1) {
    return list(
      'Transpose',
      (a[0] ?? []).map((_, j) => a.map((row) => row[j] ?? 0)),
      'Rows become columns',
    );
  }
  if (
    /product|multipl/i.test(ask) &&
    found.length === 2 &&
    a[0]?.length === b.length &&
    !/element|hadamard/i.test(text)
  ) {
    const product = a.map((row) =>
      (b[0] ?? []).map((_, j) => row.reduce((s, n, k) => s + n * (b[k]?.[j] ?? 0), 0)),
    );
    return list('Matrix product', product, 'Multiply rows by columns');
  }
  // Shapes: "a 2 × 3 matrix is multiplied by a 3 × 4 matrix".
  if (
    found.length === 0 &&
    /matri/i.test(text) &&
    /product|multipl/i.test(text) &&
    /shape|dimension|size|order/i.test(ask)
  ) {
    const shapes = [...text.matchAll(/\(?(\d+)\s*(?:[x×]|by|,)\s*(\d+)\)?/gi)].map((m) => [
      Number(m[1]),
      Number(m[2]),
    ]);
    const [[m = 0, n = 0] = [], [p = 0, q = 0] = []] = shapes;
    if (shapes.length !== 2 || n !== p) return null;
    return {
      name: 'Matrix product shape',
      result: { kind: 'shape', value: [m, q] },
      explanation: `The inner dimensions match (${n} = ${p}), so the result has the outer dimensions: ${m} × ${q}.`,
      used: [m, n, p, q],
    };
  }
  return null;
};

/** Python's len, sum, max and min on a literal list of numbers. */
export const listFunctions: Solver = ({ text }) => {
  const call = /\b(len|sum|max|min)\(\s*\[([^[\]]*)\]\s*\)/.exec(text);
  const values = (call?.[2] ?? '').split(',').map((v) => Number(v.trim() || NaN));
  if (!call || values.some(Number.isNaN)) return null;
  const name = call[1] ?? '';
  const value =
    name === 'len'
      ? values.length
      : name === 'sum'
        ? values.reduce((a, b) => a + b, 0)
        : name === 'max'
          ? Math.max(...values)
          : Math.min(...values);
  const what = { len: 'the number of items', sum: 'the total', max: 'the largest item' }[name];
  return number(
    `Python ${name}()`,
    value,
    `${name}() returns ${what ?? 'the smallest item'}, which is ${show(value)}.`,
    values,
  );
};

/** Weights plus biases of one fully connected layer. */
export const denseParameters: Solver = ({ text, ask }) => {
  if (!/parameters/i.test(ask) || !/dense|fully[- ]connected/i.test(text)) return null;
  const inputs = /(\d+)\s+(?:inputs?|input (?:units|features|neurons))/i.exec(text)?.[1];
  const outputs = /(\d+)\s+(?:outputs?|output (?:units|neurons)|units|neurons)/i.exec(text)?.[1];
  const noBias = /(?:no|without) bias/i.test(text);
  if (!inputs || !outputs || (!noBias && !/bias/i.test(text))) return null;
  const [i, o] = [Number(inputs), Number(outputs)];
  const value = i * o + (noBias ? 0 : o);
  return number(
    'Layer parameters',
    value,
    `${i} × ${o} weights${noBias ? '' : ` + ${o} biases`} = ${value}.`,
    numbersIn(text).filter((n) => n === i || n === o),
  );
};
