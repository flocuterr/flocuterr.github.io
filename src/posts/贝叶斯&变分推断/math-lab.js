// 文章内的概率实验。每个标记有独立的控件和绘图区。
(() => {
  const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
  const fmt = x => x.toFixed(3);
  const logFactorial = [0];
  for (let i = 1; i <= 1100; i++) logFactorial.push(logFactorial[i - 1] + Math.log(i));

  // 整数形状参数，在对数域计算，单独处理端点处的 0^0。
  function beta(a, b) {
    const c = logFactorial[a + b - 1] - logFactorial[a - 1] - logFactorial[b - 1];
    return x => Math.exp(c + (a === 1 ? 0 : (a - 1) * Math.log(x))
      + (b === 1 ? 0 : (b - 1) * Math.log1p(-x)));
  }

  // 对称混合后验 p，两个分量的标准差均为 0.6。
  const normal = (x, mu, sd) => Math.exp(-0.5 * ((x - mu) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));
  const target = x => (normal(x, -2, .6) + normal(x, 2, .6)) / 2;
  // 用标准正态下的中点积分分别计算两个方向的期望，避免截断到图中范围。
  const nodes = range(400, i => {
    const z = (i + .5) * .04 - 8;
    return [z, normal(z, 0, 1) * .04];
  });
  function divergences(mu, sd) {
    let reverse = 0, forward = 0;
    for (const [z, weight] of nodes) {
      const x = mu + sd * z;
      reverse += weight * (Math.log(normal(z, 0, 1) / sd) - Math.log(target(x)));
      const y = 2 + .6 * z;
      // E_p log q 用对称性合并两个分量。
      forward += weight * (Math.log(target(y)) + Math.log(sd * Math.sqrt(2 * Math.PI))
        + (y * y + mu * mu) / (2 * sd * sd));
    }
    return [reverse, forward];
  }

  function coin([n, h, a, b]) {
    const A = a + h, B = b + n - h, total = A + B;
    const mean = A / total, mode = (A - 1) / (total - 2);
    const sd = Math.sqrt(mean * (1 - mean) / (total + 1));
    return {
      estimates: [h / n, mode, mean, sd],
      curves: [beta(a, b), beta(A, B)],
      legend: [`先验 Beta(${a}, ${b})`, `后验 Beta(${A}, ${B})`],
      ticks: [0, .2, .4, .6, .8, 1], axis: '正面概率 θ',
      stats: [['MLE', h / n], ['MAP', mode], ['后验均值 μ', mean], ['后验标准差 σ', sd]],
      note: `同样的先验下，7/10 的后验标准差为 ${fmt(Math.sqrt((a+7)*(b+3)/((a+b+10)**2*(a+b+11))))}。标准差越小，后验越集中。纵轴随峰高缩放。`
    };
  }
  function vi([mu, sd]) {
    const [reverse, forward] = divergences(mu, sd);
    return {
      curves: [target, x => normal(x, mu, sd)],
      legend: ['双峰后验 p', '高斯近似 q'], ticks: [-6, -4, -2, 0, 2, 4, 6], axis: '参数 θ',
      stats: [['反向 KL(q ‖ p)', reverse], ['正向 KL(p ‖ q)', forward]],
      note: '两个峰等权，中心为 ±2，标准差均为 0.6。比较同一列的数值，越小表示该方向的拟合越好。反向 KL 每降低 1，ELBO 就增加 1。'
    };
  }

  // 位置相同的估计量共用一条线。相邻标注只移动文字，保留真实横坐标。
  function coinGuides([mle, map, mean, sd], X, width, base) {
    const marks = [];
    function add(value, label, dash) {
      const same = marks.find(m => Math.abs(m.value - value) < 1e-12);
      if (same) {
        same.label += ' / ' + label;
        return;
      }
      marks.push({ value, label, dash, x: X(value) });
    }
    add(mle, 'MLE', '7 4');
    add(map, 'MAP', '5 3 1 3');
    add(mean, '后验均值', '4 3');
    add(mean - sd, 'μ−σ', '2 4');
    add(mean + sd, 'μ+σ', '2 4');
    marks.sort((a, b) => a.x - b.x);
    let edge = 4;
    for (const mark of marks) {
      mark.half = [...mark.label].reduce((w, c) => w + (c >= '一' ? 12 : 9), 0) / 2 + 4;
      mark.center = Math.max(mark.x, edge + mark.half);
      edge = mark.center + mark.half;
    }
    edge = width - 4;
    for (const mark of [...marks].reverse()) {
      mark.center = Math.min(mark.center, edge - mark.half);
      edge = mark.center - mark.half;
    }
    return marks.map(({value, label, dash, x, center}) => `
      <g class="coin-guide" data-value="${value}">
        <title>${label} = ${value.toFixed(5)}</title>
        <text x="${center}" y="-23" text-anchor="middle" font-weight="600">${label}</text>
        <path d="M${center} -17 L${x} 4" stroke="currentColor" opacity=".52"/>
        <path d="M${x} 4 V${base}" stroke="currentColor" stroke-width="1.4"
          stroke-dasharray="${dash}" opacity=".78"/>
      </g>`).join('');
  }

  function plot(svg, { curves, ticks, axis, legend, estimates, ceiling }) {
    const w = Math.max(250, Math.floor(svg.getBoundingClientRect().width));
    const right = w - 16, base = w < 440 ? 165 : 202;
    const lo = ticks[0], hi = ticks.at(-1);
    const X = x => 41 + (right - 41) * (x - lo) / (hi - lo);
    const samples = curves.map(fn => range(1201, i => fn(lo + (hi - lo) * i / 1200)));
    const peak = Math.max(...samples.flat());
    const top = ceiling ?? Math.ceil(peak * (peak < 1 ? 10 : 1)) / (peak < 1 ? 10 : 1);
    const Y = y => base - (base - 14) * y / top;
    const paths = samples.map(values => values.map((v, i) =>
      `${i ? 'L' : 'M'}${(41 + (right - 41) * i / 1200).toFixed(2)} ${Y(v).toFixed(2)}`).join(''));
    const pad = estimates ? 38 : 0;
    svg.setAttribute('viewBox', `0 ${-pad} ${w} ${base + 48 + pad}`);
    svg.setAttribute('aria-label', `${legend.join(' 与 ')}，横轴为${axis}，纵轴为概率密度${estimates ? '，虚线表示 MLE、MAP、后验均值 μ 和 μ±σ' : ''}`);
    svg.innerHTML = range(5, i => {
      const v = top * i / 4, y = Y(v);
      return `<path d="M41 ${y}H${right}" stroke="currentColor" opacity="${i ? .14 : .5}"/>
        <text x="34" y="${y+4}" text-anchor="end">${+v.toFixed(3)}</text>`;
    }).join('') + ticks.map(t => `<text x="${X(t)}" y="${base+19}" text-anchor="middle">${t}</text>`).join('') +
      `<text x="${(41+right)/2}" y="${base+40}" text-anchor="middle">${axis}</text>
       <path d="${paths[1]}V${base}H41Z" fill="var(--curve)" opacity=".11"/>
       <g fill="none" stroke-width="2.5" stroke-linejoin="round">
         <path d="${paths[1]}" stroke="var(--curve)"/>
         <path d="${paths[0]}" stroke="currentColor" stroke-dasharray="6 4"/>
       </g>` + (estimates ? coinGuides(estimates, X, w, base) : '');
  }

  // θ ~ N(0,4), x | θ ~ N(θ,1), x=2.5。只用联合密度和熵更新参数。
  // 解析后验与证据仅用于对照，未参与梯度计算。
  function ascent(startMu, startSd, rate) {
    let mu = startMu, sd = startSd;
    return range(61, () => {
      const joint = -Math.log(4 * Math.PI) - (mu ** 2 + sd ** 2) / 8
        - ((2.5 - mu) ** 2 + sd ** 2) / 2;
      const entropy = .5 * Math.log(2 * Math.PI * Math.E * sd ** 2);
      const step = { mu, sd, joint, entropy, bound: joint + entropy };
      mu += rate * (2.5 - 1.25 * mu);
      sd += rate * (1 / sd - 1.25 * sd);
      return step;
    });
  }

  function inference(root) {
    const evidence = Math.log(normal(2.5, 0, Math.sqrt(5)));
    const posteriorSd = Math.sqrt(.8);
    root.innerHTML = `
      <strong>一个点，代表一个分布</strong>
      <div class="lab-note">先验 θ ∼ N(0, 4)，观测模型 x | θ ∼ N(θ, 1)，观测值 x = 2.5。虚线是解析后验 N(2, 0.8)，第二个参数为方差。</div>
      <div class="lab-actions">
        <button type="button" class="vi-play">播放</button><button type="button">上一步</button>
        <button type="button">下一步</button><button type="button">重置</button>
      </div>
      <div class="vi-scrub"><input type="range" aria-label="优化步数" min="0" max="60" value="0"><span></span></div>
      <div class="lab-key"><span>后验 p(θ | x)</span><span>近似 q(θ)</span><small>概率密度</small></div>
      <svg role="img"></svg>
      <div class="vi-pair">
        <div>参数轨迹 · 横轴 μ，纵轴 σ<svg role="img" aria-label="横轴均值，纵轴标准差，圆点为当前分布，十字为最优点"></svg></div>
        <div>ELBO · 虚线为 log p(x)<svg role="img" aria-label="证据下界随迭代步数的变化"></svg></div>
      </div>
      <div class="lab-stats"></div>
      <div class="vi-equation"></div>
      <div class="lab-controls">
        ${[['初始均值 μ',-3,3,.1,-1.5],['初始标准差 σ',.4,2,.05,1.9],['学习率',.03,.2,.01,.1]].map(([name,min,max,step,value]) =>
          `<label>${name}<span></span><input aria-label="${name}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"></label>`).join('')}
      </div>
      <div class="lab-note">等高线上的分布有相同的 ELBO，十字标出解析后验。每一步沿 ELBO 的梯度更新 μ 和 σ。调整初值或学习率会从第 0 步重新计算。</div>`;
    const [play, back, next, reset] = root.querySelectorAll('button');
    const [slider, ...controls] = root.querySelectorAll('input');
    const [density, trail, history] = root.querySelectorAll('svg');
    let states, index = 0, timer;
    const line = (pts, color = 'currentColor', weight = 1) =>
      `<polyline points="${pts.join(' ')}" stroke="${color}" stroke-width="${weight}" fill="none" stroke-linejoin="round"/>`;
    const dot = (x, y) => `<circle cx="${x}" cy="${y}" r="4" fill="var(--curve)" stroke="var(--bg)"/>`;
    const label = (x,y,t,anchor='middle') => `<text x="${x}" y="${y}" text-anchor="${anchor}">${t}</text>`;
    function charts() {
      const width = Math.max(230, Math.floor(trail.getBoundingClientRect().width));
      const right = width - 14;
      for (const svg of [trail, history]) svg.setAttribute('viewBox', `0 0 ${width} 151`);
      const x = mu => 34 + (right - 34) * (mu + 3.2) / 6.4;
      const y = sd => 125 - (sd - .2) * 57;
      // KL = (μ−2)²/1.6 + (σ²/0.8−1−log(σ²/0.8))/2。逐行求等高线内部的左右边界。
      let bands = '';
      for (const level of [16, 9, 5, 2.5, 1, .35, .08, .01]) {
        const left = [], opposite = [];
        for (let i=0; i<=200; i++) {
          const s = .2 + i / 100, r = s*s/.8;
          const d = level - (r - 1 - Math.log(r))/2;
          if (d < 0) continue;
          const span = Math.sqrt(1.6*d);
          left.push(`${x(Math.max(-3.2,2-span))},${y(s)}`);
          opposite.push(`${x(Math.min(3.2,2+span))},${y(s)}`);
        }
        bands += `<polygon points="${left.concat(opposite.reverse()).join(' ')}" fill="var(--curve)" fill-opacity=".065" stroke="currentColor" stroke-opacity=".16"/>`;
      }
      trail.innerHTML = bands + [-3,0,2,3].map(t=>label(x(t),143,t)).join('')
        + [.4,1,2].map(t=>label(28,y(t)+4,t,'end')).join('')
        + `<path d="M${x(2)-7} ${y(posteriorSd)}h14m-7 -7v14" stroke="currentColor" stroke-width="2"/><g></g>`;
      const floor = Math.min(states[0].bound,evidence-.05);
      const X = i => 62+(right-62)*i/(states.length-1);
      const Y = v => 14+108*(evidence-v)/(evidence-floor);
      history.innerHTML = `<path d="M62 14H${right}" stroke="currentColor" stroke-dasharray="5 4"/>
        <path d="M62 122H${right}" stroke="currentColor" opacity=".2"/>`
        + label(56,18,fmt(evidence),'end') + label(56,126,fmt(floor),'end')
        + [0,30,60].map(t=>label(X(t),143,t)).join('') + '<g></g>';
      states.forEach(({mu,sd,bound},i)=>{
        states[i].point = [x(mu),y(sd)];
        states[i].score = [X(i),Y(bound)];
      });
    }
    function draw() {
      const s = states[index];
      slider.value = index;
      slider.nextElementSibling.textContent = `第 ${index} / 60 步`;
      back.disabled = !index;
      next.disabled = index === states.length-1;
      play.textContent = timer ? '暂停' : next.disabled ? '重播' : '播放';
      plot(density, { curves: [v=>normal(v,2,posteriorSd),v=>normal(v,s.mu,s.sd)],
        ticks: [-6,-4,-2,0,2,4,6], axis: '参数 θ', legend: ['后验 p','近似 q'],
        ceiling: Math.max(.5, Math.ceil(4 / Math.min(states[0].sd,posteriorSd))/10) });
      for (const [svg,key] of [[trail,'point'],[history,'score']]) {
        svg.querySelector('g').innerHTML = line(states.slice(0,index+1).map(t=>t[key].join(',')),'var(--curve)',2)
          + dot(...s[key]);
      }
      root.querySelector('.lab-stats').innerHTML = [['均值 μ',s.mu],['标准差 σ',s.sd],['ELBO',s.bound],['KL(q ‖ p)',Math.max(0,evidence-s.bound)]]
        .map(([name,v])=>`<div>${name}<b>${name.startsWith('KL') && v < .0005 ? '&lt;0.001' : fmt(v)}</b></div>`).join('');
      root.querySelector('.vi-equation').textContent = `期望对数联合密度 ${fmt(s.joint)} ＋ 熵 ${fmt(s.entropy)} ≈ ELBO ${fmt(s.bound)}`;
    }
    function stop() { clearInterval(timer); timer = null; }
    function seek(i) { stop(); index=i; draw(); }
    function start() {
      stop();
      const values = controls.map(el=>el.valueAsNumber);
      controls.forEach(el=>el.previousElementSibling.textContent=el.valueAsNumber.toFixed(2));
      states = ascent(...values);
      charts(); seek(0);
    }
    play.onclick = () => {
      if (timer) return seek(index);
      if (next.disabled) index = 0;
      timer = setInterval(()=>{
        if (++index === states.length-1) stop();
        draw();
      },180);
      draw();
    };
    back.onclick = ()=>seek(index-1);
    next.onclick = ()=>seek(index+1);
    reset.onclick = ()=>seek(0);
    slider.oninput = ()=>seek(slider.valueAsNumber);
    controls.forEach(el=>el.oninput=start);
    start();
    new ResizeObserver(()=>{charts();draw();}).observe(trail);
  }

  for (const root of document.querySelectorAll('.math-lab')) {
    if (root.dataset.lab === 'vi-step') { inference(root); continue; }
    const isCoin = root.dataset.lab === 'coin';
    const controls = isCoin ? [['投掷次数 n', 1, 1000, 1], ['正面次数 h', 0, 10, 1],
      ['先验 α', 1, 30, 1], ['先验 β', 1, 30, 1]] :
      [['均值 μ', -3, 3, .01], ['标准差 σ', .2, 2.5, .01]];
    const presets = isCoin ? [['7 / 10', 10, 7], ['700 / 1000', 1000, 700], ['偏向反面', 10, 7, 2, 8]] :
      [['贴近左峰', -2, .6], ['覆盖双峰', 0, 2.09], ['贴近右峰', 2, .6]];
    const initial = isCoin ? [10, 7, 1, 1] : [-1, 1.2];
    root.innerHTML = `
      <strong>${isCoin ? '正面频率相同，估计有多精确？' : '一个高斯分布，能拟合两座峰吗？'}</strong>
      <div class="lab-actions">${[...presets, ['重置']].map(([name]) => `<button type="button">${name}</button>`).join('')}</div>
      <div class="lab-key"><span></span><span></span><small>纵轴为概率密度</small></div>
      <svg role="img"></svg>
      <div class="lab-stats" aria-live="polite" aria-atomic="true"></div>
      <div class="lab-controls">${controls.map(([label, min, max, step]) =>
        `<label>${label}<span></span><input type="range" aria-label="${label}" min="${min}" max="${max}" step="${step}"></label>`).join('')}</div>
      <div class="lab-note"></div>`;
    const inputs = [...root.querySelectorAll('input')];
    const svg = root.querySelector('svg');
    let model;
    function draw() {
      const values = inputs.map(input => input.valueAsNumber);
      inputs.forEach((input, i) => input.previousElementSibling.textContent = isCoin ? values[i] : values[i].toFixed(2));
      model = isCoin ? coin(values) : vi(values);
      root.querySelectorAll('.lab-key span').forEach((el, i) => el.textContent = model.legend[i]);
      root.querySelector('.lab-stats').innerHTML = model.stats.map(([name, v]) => `<div>${name}<b>${fmt(v)}</b></div>`).join('');
      root.querySelector('.lab-note').textContent = model.note;
      plot(svg, model);
    }
    function set(values) {
      if (isCoin) inputs[1].max = values[0];
      values.forEach((value, i) => inputs[i].value = value);
      draw();
    }
    root.querySelectorAll('button').forEach((button, i) => {
      button.onclick = () => set(presets[i]?.slice(1) ?? initial);
    });
    root.oninput = event => {
      if (isCoin && event.target === inputs[0]) inputs[1].max = inputs[0].value;
      draw();
    };
    set(initial);
    new ResizeObserver(() => plot(svg, model)).observe(root);
  }
})();
