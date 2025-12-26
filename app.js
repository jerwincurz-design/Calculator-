/* ==========================================================
   Neon Border Calculator — app.js
   - Layout matches the reference image
   - Dynamic display: autoshrink + horizontal scroll
   - Supports negative numbers properly (+ - * /)
   - Percent converts the current number to number/100
   - Safe evaluator (no raw eval)
   ========================================================== */

   const outEl  = document.getElementById("out");
   const exprEl = document.getElementById("expr");
   const keysEl = document.querySelector(".keys");
   
   let expr = "";        // user input expression (e.g., "-5*-2+3.1")
   let justEvaluated = false;
   
   const OPS = new Set(["+","-","*","/"]);
   
   function render() {
     // show expression line smaller (nice UX)
     exprEl.textContent = expr || "";
   
     // show main output as "current expression" while typing
     // but if empty, show 0
     const shown = expr ? pretty(expr) : "0";
     outEl.textContent = shown;
   
     // dynamic sizing + keep newest visible
     fitOutput();
     scrollOutputRight();
   }
   
   function pretty(s){
     // Replace operators for display only
     return s
       .replaceAll("*","×")
       .replaceAll("/","÷")
       .replaceAll("-", "−");
   }
   
   function scrollOutputRight(){
     // always keep end visible
     outEl.scrollLeft = outEl.scrollWidth;
   }
   
   /* Auto shrink font-size when text gets too wide */
   function fitOutput(){
     // base size comes from CSS variable --outSize on .out
     const base = 56; // must match-ish your CSS default
     const min  = 22;
   
     // reset size first
     outEl.style.setProperty("--outSize", base + "px");
   
     // if it overflows, shrink down
     let size = base;
     // Use a few iterations; fast and stable
     while (size > min && outEl.scrollWidth > outEl.clientWidth + 1){
       size -= 2;
       outEl.style.setProperty("--outSize", size + "px");
     }
   }
   
   /* ===================== Input rules helpers ===================== */
   
   function lastChar(){
     return expr.length ? expr[expr.length - 1] : "";
   }
   
   function isAtStartOrAfterOp(){
     if (!expr) return true;
     const lc = lastChar();
     return OPS.has(lc);
   }
   
   function appendNumber(ch){
     if (justEvaluated){
       // typing a number after equals starts fresh
       expr = "";
       justEvaluated = false;
     }
   
     // decimal rules: prevent multiple decimals in the current number
     if (ch === "."){
       const lastNum = getLastNumber(expr);
       if (lastNum.includes(".")) return; // block extra dot
       if (lastNum === "" || lastNum === "-" ) {
         // if dot is first, make it "0."
         expr += "0.";
         render();
         return;
       }
     }
   
     expr += ch;
     render();
   }
   
   function appendOp(op){
     if (!expr && op !== "-"){
       // only allow leading negative
       return;
     }
   
     if (justEvaluated){
       justEvaluated = false;
     }
   
     const lc = lastChar();
   
     // If last char is an operator:
     if (OPS.has(lc)){
       // allow unary minus after an operator (e.g., 5 * -2)
       if (op === "-" && lc !== "-"){
         expr += "-";
         render();
         return;
       }
       // otherwise replace the operator
       expr = expr.slice(0, -1) + op;
       render();
       return;
     }
   
     expr += op;
     render();
   }
   
   function clearAll(){
     expr = "";
     justEvaluated = false;
     render();
   }
   
   function backspace(){
     if (justEvaluated){
       // if you just evaluated, backspace behaves like clear
       clearAll();
       return;
     }
     expr = expr.slice(0, -1);
     render();
   }
   
   function percent(){
     // Convert the last number into (lastNumber / 100)
     if (!expr) return;
     if (justEvaluated) justEvaluated = false;
   
     const { start, end, text } = getLastNumberRange(expr);
     if (!text || text === "-") return;
   
     const n = Number(text);
     if (!Number.isFinite(n)) return;
   
     const replaced = String(n / 100);
     expr = expr.slice(0, start) + replaced + expr.slice(end);
     render();
   }
   
   /* ===================== Evaluator (safe) ===================== */
   /*
     Grammar handled:
     - binary + - * /
     - unary minus (negative numbers) in any position that allows it
     - decimals
   */
   
   function tokenize(input){
     const s = input.replace(/\s+/g,"");
     const tokens = [];
     let i = 0;
   
     while (i < s.length){
       const c = s[i];
   
       // number (with decimals)
       if (isDigit(c) || c === "."){
         let j = i;
         let dot = 0;
         while (j < s.length && (isDigit(s[j]) || s[j] === ".")){
           if (s[j] === ".") dot++;
           if (dot > 1) break;
           j++;
         }
         const num = s.slice(i, j);
         if (num === ".") throw new Error("Invalid number");
         tokens.push({ type:"num", value: Number(num) });
         i = j;
         continue;
       }
   
       // operator
       if (OPS.has(c)){
         tokens.push({ type:"op", value: c });
         i++;
         continue;
       }
   
       throw new Error("Invalid character");
     }
   
     return tokens;
   }
   
   function toRPN(tokens){
     // Shunting-yard with unary minus handling
     const out = [];
     const stack = [];
   
     function prec(op){
       if (op === "u-") return 3;
       if (op === "*" || op === "/") return 2;
       if (op === "+" || op === "-") return 1;
       return 0;
     }
   
     function assoc(op){
       return op === "u-" ? "right" : "left";
     }
   
     for (let idx = 0; idx < tokens.length; idx++){
       const t = tokens[idx];
   
       if (t.type === "num"){
         out.push(t);
         continue;
       }
   
       // operator: detect unary minus
       let op = t.value;
       const prev = tokens[idx - 1];
       const isUnaryMinus =
         op === "-" &&
         (
           idx === 0 ||
           (prev && prev.type === "op") // after another op
         );
   
       if (isUnaryMinus) op = "u-";
   
       while (stack.length){
         const top = stack[stack.length - 1];
         if (top.type !== "op") break;
   
         const pTop = prec(top.value);
         const pOp  = prec(op);
   
         if (
           (assoc(op) === "left"  && pOp <= pTop) ||
           (assoc(op) === "right" && pOp <  pTop)
         ){
           out.push(stack.pop());
         } else break;
       }
   
       stack.push({ type:"op", value: op });
     }
   
     while (stack.length) out.push(stack.pop());
     return out;
   }
   
   function evalRPN(rpn){
     const st = [];
   
     for (const t of rpn){
       if (t.type === "num"){
         st.push(t.value);
         continue;
       }
   
       if (t.type === "op"){
         if (t.value === "u-"){
           if (st.length < 1) throw new Error("Bad expression");
           st.push(-st.pop());
           continue;
         }
   
         if (st.length < 2) throw new Error("Bad expression");
         const b = st.pop();
         const a = st.pop();
   
         let res;
         if (t.value === "+") res = a + b;
         else if (t.value === "-") res = a - b;
         else if (t.value === "*") res = a * b;
         else if (t.value === "/"){
           if (b === 0) throw new Error("Cannot divide by zero");
           res = a / b;
         } else throw new Error("Unknown operator");
   
         st.push(res);
         continue;
       }
     }
   
     if (st.length !== 1) throw new Error("Bad expression");
     return st[0];
   }
   
   function equals(){
     if (!expr) return;
   
     // don’t evaluate if ends with operator (except unary minus alone)
     const lc = lastChar();
     if (OPS.has(lc)) return;
   
     try{
       const tokens = tokenize(expr);
       const rpn = toRPN(tokens);
       const result = evalRPN(rpn);
   
       // display result and keep expression as result for chaining
       const clean = normalizeNumber(result);
       exprEl.textContent = pretty(expr) + " =";
       expr = clean;
       justEvaluated = true;
   
       outEl.textContent = pretty(expr);
       fitOutput();
       scrollOutputRight();
     }catch(err){
       // error display (still in theme, no stray colors)
       exprEl.textContent = "";
       outEl.textContent = "Error";
       outEl.style.setProperty("--outSize", "44px");
       // keep expression so user can backspace/fix
       justEvaluated = false;
       setTimeout(() => render(), 650);
     }
   }
   
   function normalizeNumber(n){
     // remove floating noise but keep precision
     if (!Number.isFinite(n)) return "Error";
     // round tiny floating errors
     const rounded = Math.round((n + Number.EPSILON) * 1e12) / 1e12;
     return String(rounded);
   }
   
   function isDigit(c){
     return c >= "0" && c <= "9";
   }
   
   /* Get last number string for decimal checking */
   function getLastNumber(s){
     const { text } = getLastNumberRange(s);
     return text;
   }
   
   function getLastNumberRange(s){
     // Scan from end to find last numeric token possibly starting with unary '-'
     let i = s.length - 1;
     if (i < 0) return { start:0, end:0, text:"" };
   
     // move back through digits/dot
     while (i >= 0 && (isDigit(s[i]) || s[i] === ".")) i--;
   
     // handle unary minus if present
     const end = i + 1;
     if (end === s.length) {
       // ended on an operator, so no number
       return { start: s.length, end: s.length, text:"" };
     }
   
     let start = i + 1;
   
     // check for '-' directly before number that is unary
     if (i >= 0 && s[i] === "-"){
       const before = s[i - 1];
       if (i === 0 || OPS.has(before)){
         start = i; // include '-'
       }
     }
   
     return { start, end: s.length, text: s.slice(start) };
   }
   
   /* ===================== Click handling ===================== */
   
   keysEl.addEventListener("click", (e) => {
     const btn = e.target.closest("button");
     if (!btn) return;
   
     const num = btn.dataset.num;
     const op  = btn.dataset.op;
     const act = btn.dataset.action;
   
     if (num != null) appendNumber(num);
     else if (op) appendOp(op);
     else if (act === "clear") clearAll();
     else if (act === "backspace") backspace();
     else if (act === "percent") percent();
     else if (act === "equals") equals();
   });
   
   /* ===================== Keyboard support ===================== */
   document.addEventListener("keydown", (e) => {
     const k = e.key;
   
     if (k >= "0" && k <= "9") appendNumber(k);
     else if (k === ".") appendNumber(".");
     else if (k === "+") appendOp("+");
     else if (k === "-") appendOp("-");
     else if (k === "*" ) appendOp("*");
     else if (k === "/" ) appendOp("/");
     else if (k === "Enter" || k === "=") { e.preventDefault(); equals(); }
     else if (k === "Backspace") backspace();
     else if (k.toLowerCase() === "c" || k === "Escape") clearAll();
     else if (k === "%") percent();
   });
   
   /* boot */
   render();