/* ============================================================
   InstaWrapped 2026 — Interactive 9:16 Story Deck Renderer
   Generates 8–12 dynamic cards strictly from actual stats.
   ============================================================ */

window.InstaWrapped = window.InstaWrapped || {};

window.InstaWrapped.wrapped = (() => {
  let currentStats = null;
  let slides = [];
  let currentIndex = 0;
  let activeCharts = [];
  let blurNames = false;
  let touchStartX = null;

  const esc = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString() : '—');

  function destroyActiveCharts() {
    while (activeCharts.length > 0) {
      const ch = activeCharts.pop();
      try { ch.destroy(); } catch { /* ignore */ }
    }
  }

  function cardFooterHtml(rightLabel = '2026 Recap') {
    return `
      <div class="card-footer">
        <span class="card-footer-brand">
          <svg width="13" height="13" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <rect x="4" y="4" width="56" height="56" rx="16" fill="#ff2e93"/>
            <rect x="14" y="14" width="36" height="36" rx="10" stroke="#fff" stroke-width="5"/>
            <circle cx="32" cy="32" r="8.5" stroke="#c6ff00" stroke-width="5"/>
          </svg>
          InstaWrapped 2026
        </span>
        <span>${esc(rightLabel)}</span>
      </div>
    `;
  }

  /**
   * Builds the slide list dynamically based on which real data exists.
   * Unavailable metrics are never displayed as fabricated zeros.
   */
  function buildSlides(stats) {
    const deck = [];

    // 1. Introduction (always included)
    deck.push({
      id: 'intro',
      backdrop: 'radial-gradient(circle at 20% 20%, #ff2e93, #5e22d4 55%, #00d4ff)',
      render: () => `
        <div class="story-card theme-intro">
          <div class="geo geo-grid"></div>
          <div class="geo geo-ring" style="width:260px;height:260px;top:-80px;right:-90px;"></div>
          <div class="geo geo-blob" style="width:200px;height:200px;background:#00d4ff;bottom:-60px;left:-60px;"></div>

          <div class="anim-pop">
            <span class="card-kicker">InstaWrapped &bull; ${stats.year}</span>
          </div>

          <div class="card-body">
            <div class="intro-year-giant anim-pop anim-d1">${stats.year}</div>
            <h2 class="card-title card-title-xl anim-pop anim-d2">
              2026 looked a little something like this...
            </h2>
            <p class="card-subtitle anim-pop anim-d3">
              Ready to see the moments, numbers, and habits that shaped your year on Instagram?
            </p>
            <div class="coverage-pill anim-pop anim-d4">
              <span>📅</span>
              <span>${esc(stats.coverage.label)}</span>
            </div>
          </div>

          ${cardFooterHtml('100% On-Device')}
        </div>
      `
    });

    // 2. Your Instagram Numbers (only tiles with real non-null data)
    const numTiles = [];
    if (stats.totalLikesGiven !== null) numTiles.push({ label: 'Likes Given', value: stats.totalLikesGiven, accent: true });
    if (stats.totalComments !== null) numTiles.push({ label: 'Comments Made', value: stats.totalComments });
    if (stats.totalPosts !== null) numTiles.push({ label: 'Posts & Reels', value: stats.totalPosts });
    if (stats.totalStories !== null) numTiles.push({ label: 'Stories Shared', value: stats.totalStories });
    if (stats.totalMessages !== null) numTiles.push({ label: 'DM Messages', value: stats.totalMessages });
    if (stats.followerGrowth?.totalFollowers !== undefined && stats.followerGrowth?.totalFollowers !== null) {
      numTiles.push({ label: 'Followers (Snapshot)', value: stats.followerGrowth.totalFollowers });
    }
    if (stats.followingActivity?.totalFollowing !== null && stats.followingActivity?.totalFollowing !== undefined) {
      numTiles.push({ label: 'Following (Snapshot)', value: stats.followingActivity.totalFollowing });
    }

    if (numTiles.length > 0) {
      const displayTiles = numTiles.slice(0, 6);
      // Make first tile span 2 columns if odd count or >= 3 tiles for dramatic layout
      const makeHeroFirst = displayTiles.length % 2 === 1;
      deck.push({
        id: 'numbers',
        backdrop: 'radial-gradient(circle at 30% 30%, #8b5cf6, #ff2e93 65%, #120624)',
        render: () => `
          <div class="story-card theme-numbers">
            <div class="geo geo-ring" style="width:240px;height:240px;bottom:-70px;right:-70px;border-color:rgba(198,255,0,0.28);"></div>
            <div class="geo geo-stripe" style="top:18%;"></div>

            <div>
              <span class="card-kicker anim-pop">The Big Picture</span>
              <h2 class="card-title anim-pop anim-d1">Your Instagram Numbers</h2>
              <p class="card-subtitle anim-pop anim-d2">Every recorded highlight from your ${stats.year} export.</p>
            </div>

            <div class="card-body">
              <div class="stat-bento">
                ${displayTiles.map((tile, i) => `
                  <div class="stat-tile anim-pop anim-d${Math.min(i + 1, 5)} ${makeHeroFirst && i === 0 ? 'span-2' : ''} ${tile.accent && !(makeHeroFirst && i === 0) ? 'accent-lime' : ''}">
                    <div class="stat-value" data-countup="${tile.value}" data-final-text="${fmt(tile.value)}">${fmt(tile.value)}</div>
                    <div class="stat-label">${esc(tile.label)}</div>
                  </div>
                `).join('')}
              </div>
              ${stats.totalEvents2026 > 0 ? `<div class="note-chip anim-pop anim-d5">Only categories found in your ZIP are shown — missing stats are never listed as zero.</div>` : ''}
            </div>

            ${cardFooterHtml('Your 2026 Totals')}
          </div>
        `
      });
    }

    // 3. Your Social Circle (Followers / Following / Unfollowed)
    if (stats.followerGrowth || stats.followingActivity) {
      const fg = stats.followerGrowth;
      const fa = stats.followingActivity;
      const tiles = [];
      if (fg) tiles.push({ label: 'Total Followers (Snapshot)', value: fg.totalFollowers, highlight: true });
      if (fg && fg.newFollowersInYear !== null) tiles.push({ label: `New Followers (${stats.year})`, value: fg.newFollowersInYear });
      if (fa && fa.totalFollowing !== null) tiles.push({ label: 'Total Following (Snapshot)', value: fa.totalFollowing });
      if (fa && fa.followedInYear !== null) tiles.push({ label: `Followed in ${stats.year}`, value: fa.followedInYear });
      if (fa && fa.unfollowedInYear !== null) tiles.push({ label: `Unfollowed in ${stats.year}`, value: fa.unfollowedInYear });

      deck.push({
        id: 'social-circle',
        backdrop: 'radial-gradient(circle at 25% 25%, #c6ff00, #0d4b52 55%, #061820)',
        render: () => `
          <div class="story-card theme-circle">
            <div class="geo geo-ring" style="width:280px;height:280px;top:24%;right:-110px;border-color:rgba(198,255,0,0.3);"></div>
            <div class="geo geo-ring" style="width:170px;height:170px;top:33%;right:-55px;border-color:rgba(0,212,255,0.32);"></div>

            <div>
              <span class="card-kicker anim-pop">Your Circle</span>
              <h2 class="card-title anim-pop anim-d1">People in your orbit.</h2>
              <p class="card-subtitle anim-pop anim-d2">A look at how your Instagram community shaped up.</p>
            </div>

            <div class="card-body">
              <div class="stat-bento">
                ${tiles.map((t, i) => `
                  <div class="stat-tile ${t.highlight ? 'accent-lime span-2' : ''} anim-pop anim-d${Math.min(i + 1, 5)}">
                    <div class="stat-value" data-countup="${t.value}" data-final-text="${fmt(t.value)}">${fmt(t.value)}</div>
                    <div class="stat-label">${esc(t.label)}</div>
                  </div>
                `).join('')}
              </div>
              <div class="note-chip anim-pop anim-d5">
                Snapshot totals reflect accounts listed at export time; year counts use timestamps included inside your JSON files.
              </div>
            </div>

            ${cardFooterHtml('Social Circle')}
          </div>
        `
      });
    }

    // 4. Your Most Interacted People (Likes, Comments, DM counts — zero message text!)
    if (stats.topInteractions && stats.topInteractions.length > 0) {
      deck.push({
        id: 'top-people',
        hasNames: true,
        backdrop: 'radial-gradient(circle at 75% 20%, #ff5a36, #9b1256 55%, #2d0626)',
        render: () => `
          <div class="story-card theme-people ${blurNames ? 'blur-names' : ''}">
            <div class="geo geo-blob" style="width:240px;height:240px;background:#ffbe0b;top:-80px;right:-80px;"></div>
            <div class="geo geo-ring" style="width:210px;height:210px;bottom:-80px;left:-80px;"></div>

            <div>
              <span class="card-kicker anim-pop">Inner Circle</span>
              <h2 class="card-title anim-pop anim-d1">Most Interacted People</h2>
              <p class="card-subtitle anim-pop anim-d2">Ranked by likes, comments &amp; DM counts available in your export.</p>
            </div>

            <div class="card-body">
              <div class="rank-list">
                ${stats.topInteractions.map((person, i) => {
                  const parts = [];
                  if (person.messages > 0) parts.push(`${fmt(person.messages)} DMs`);
                  if (person.likes > 0) parts.push(`${fmt(person.likes)} likes`);
                  if (person.comments > 0) parts.push(`${fmt(person.comments)} comments`);
                  return `
                    <div class="rank-item ${i === 0 ? 'rank-1' : ''} anim-pop anim-d${i + 1}">
                      <div class="rank-pos">${i + 1}</div>
                      <div class="rank-main">
                        <div class="rank-handle">@${esc(person.name)}</div>
                        <div class="rank-breakdown">${esc(parts.join(' · '))}</div>
                      </div>
                      <div class="rank-score">${fmt(person.total)}</div>
                    </div>
                  `;
                }).join('')}
              </div>
              <div class="note-chip anim-pop anim-d5">
                Tip: Use "Blur Names" at the top before sharing screenshots publicly. No DM message text is ever read or shown.
              </div>
            </div>

            ${cardFooterHtml('Top Connections')}
          </div>
        `
      });
    }

    // 5. Your Instagram Personality (always included when stats exist)
    if (stats.personality) {
      const p = stats.personality;
      deck.push({
        id: 'personality',
        backdrop: 'radial-gradient(circle at 50% 35%, #ff2e93, #4f17ff 55%, #ffbe0b)',
        render: () => `
          <div class="story-card theme-personality">
            <div class="geo geo-ring" style="width:320px;height:320px;top:50%;left:50%;transform:translate(-50%,-50%);border-color:rgba(255,255,255,0.22);"></div>
            <div class="geo geo-ring" style="width:220px;height:220px;top:50%;left:50%;transform:translate(-50%,-50%);border-color:rgba(255,255,255,0.16);"></div>

            <div>
              <span class="card-kicker anim-pop">Your ${stats.year} Vibe</span>
            </div>

            <div class="card-body">
              <div class="personality-emoji anim-pop anim-d1">${p.emoji}</div>
              <h2 class="personality-title anim-pop anim-d2">${esc(p.title)}</h2>
              <p class="card-subtitle anim-pop anim-d2" style="font-weight:600;margin-top:6px;">${esc(p.tagline)}</p>
              <p class="personality-desc anim-pop anim-d3">${esc(p.description)}</p>
              <div class="reason-chips anim-pop anim-d4">
                ${p.reasons.map((r) => `<div class="reason-chip">✦ ${esc(r)}</div>`).join('')}
              </div>
            </div>

            ${cardFooterHtml('Data-Backed Persona')}
          </div>
        `
      });
    }

    // 6. Your Most Active Month (with Chart.js sparkline)
    if (stats.mostActiveMonth) {
      const m = stats.mostActiveMonth;
      deck.push({
        id: 'most-active-month',
        backdrop: 'radial-gradient(circle at 80% 70%, #00d4ff, #1f33a8 55%, #070e24)',
        render: () => `
          <div class="story-card theme-month">
            <div class="geo geo-grid"></div>
            <div class="geo geo-blob" style="width:230px;height:230px;background:#00d4ff;top:-50px;left:-60px;"></div>

            <div>
              <span class="card-kicker anim-pop">Peak Momentum</span>
              <h2 class="card-title anim-pop anim-d1">Your most active month was...</h2>
            </div>

            <div class="card-body">
              <div class="hero-stat-block anim-pop anim-d2">
                <div class="hero-word">${esc(m.month)}</div>
                <div class="hero-count-pill">
                  <span data-countup="${m.count}" data-final-text="${fmt(m.count)}">${fmt(m.count)}</span>
                  <span style="opacity:0.8;font-weight:500;">recorded actions</span>
                </div>
              </div>
              <div class="chart-wrap anim-pop anim-d3">
                <canvas class="js-peak-month-chart" aria-label="Monthly activity chart highlighting ${esc(m.month)}"></canvas>
              </div>
            </div>

            ${cardFooterHtml('Monthly Peak')}
          </div>
        `,
        onMount: (el) => {
          const canvas = el.querySelector('.js-peak-month-chart');
          if (!canvas || typeof window.Chart !== 'function') return;
          const labels = stats.monthlyActivity.map((x) => x.shortName);
          const values = stats.monthlyActivity.map((x) => x.total);
          const colors = stats.monthlyActivity.map((x) => (x.index === m.index ? '#c6ff00' : 'rgba(255,255,255,0.38)'));
          const ch = new window.Chart(canvas.getContext('2d'), {
            type: 'bar',
            data: {
              labels,
              datasets: [{
                data: values,
                backgroundColor: colors,
                borderRadius: 6,
                borderSkipped: false
              }]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              animation: { duration: 600 },
              plugins: { legend: { display: false }, tooltip: { enabled: true } },
              scales: {
                x: {
                  grid: { display: false },
                  ticks: { color: 'rgba(255,255,255,0.78)', font: { size: 9, weight: '600' } }
                },
                y: { display: false, beginAtZero: true }
              }
            }
          });
          activeCharts.push(ch);
        }
      });
    }

    // 7. Your Busiest Day
    if (stats.mostActiveDay) {
      const d = stats.mostActiveDay;
      const bdItems = [
        { label: 'Likes', val: d.breakdown.likes },
        { label: 'Messages', val: d.breakdown.messages },
        { label: 'Comments', val: d.breakdown.comments },
        { label: 'Stories', val: d.breakdown.stories },
        { label: 'Posts / Reels', val: d.breakdown.posts },
        { label: 'Story Interacts', val: d.breakdown.storyInteractions }
      ].filter((x) => x.val > 0);
      const maxBd = Math.max(1, ...bdItems.map((x) => x.val));

      deck.push({
        id: 'busiest-day',
        backdrop: 'radial-gradient(circle at 20% 80%, #ffbe0b, #c83e09 55%, #2a0c02)',
        render: () => `
          <div class="story-card theme-day">
            <div class="geo geo-stripe" style="bottom:20%;background:linear-gradient(90deg,transparent,rgba(255,190,11,0.22),transparent);"></div>
            <div class="geo geo-ring" style="width:220px;height:220px;top:-60px;right:-60px;border-color:rgba(255,255,255,0.25);"></div>

            <div>
              <span class="card-kicker anim-pop">One Unforgettable Day</span>
              <h2 class="card-title anim-pop anim-d1">Your busiest day of ${stats.year}</h2>
            </div>

            <div class="card-body">
              <div class="hero-stat-block anim-pop anim-d2">
                <div class="hero-word white" style="font-size:2.5rem;">${esc(d.weekday)}</div>
                <div style="font-family:var(--font-display);font-size:1.35rem;font-weight:700;color:#fff2a6;margin-top:4px;">${esc(d.displayDate)}</div>
                <div class="hero-count-pill">
                  <span data-countup="${d.count}" data-final-text="${fmt(d.count)}">${fmt(d.count)}</span>
                  <span style="opacity:0.85;font-weight:500;">actions in 24 hrs</span>
                </div>
              </div>

              ${bdItems.length > 0 ? `
                <div class="breakdown-list anim-pop anim-d3">
                  ${bdItems.slice(0, 4).map((item) => `
                    <div class="bd-row">
                      <div class="bd-head"><span>${esc(item.label)}</span><span>${fmt(item.val)}</span></div>
                      <div class="bd-track"><div class="bd-fill" style="width:${Math.max(8, Math.round((item.val / maxBd) * 100))}%"></div></div>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
            </div>

            ${cardFooterHtml('Peak Day Spotlight')}
          </div>
        `
      });
    }

    // 8. Your Content Journey (Posts, Reels, Stories + optional local gallery)
    if (stats.postingInsights && (stats.totalPosts > 0 || stats.totalStories > 0)) {
      const pi = stats.postingInsights;
      const gallery = stats.mediaPreviewUrls || [];
      deck.push({
        id: 'content-journey',
        backdrop: 'radial-gradient(circle at 85% 20%, #d81b60, #5c197a 55%, #190d28)',
        render: () => `
          <div class="story-card theme-content">
            <div class="geo geo-blob" style="width:200px;height:200px;background:#ff2e93;bottom:-60px;right:-40px;"></div>

            <div>
              <span class="card-kicker anim-pop">Creator Mode</span>
              <h2 class="card-title anim-pop anim-d1">Your Content Journey</h2>
              <p class="card-subtitle anim-pop anim-d2">Everything you published to the grid and your story bar.</p>
            </div>

            <div class="card-body">
              <div class="stat-bento">
                ${stats.totalPosts !== null ? `
                  <div class="stat-tile accent-lime anim-pop anim-d2">
                    <div class="stat-value" data-countup="${stats.totalPosts}" data-final-text="${fmt(stats.totalPosts)}">${fmt(stats.totalPosts)}</div>
                    <div class="stat-label">Posts &amp; Reels</div>
                  </div>
                ` : ''}
                ${stats.totalStories !== null ? `
                  <div class="stat-tile anim-pop anim-d3">
                    <div class="stat-value" data-countup="${stats.totalStories}" data-final-text="${fmt(stats.totalStories)}">${fmt(stats.totalStories)}</div>
                    <div class="stat-label">Stories Posted</div>
                  </div>
                ` : ''}
                ${pi.mostActivePostingMonth ? `
                  <div class="stat-tile span-2 anim-pop anim-d4">
                    <div class="stat-value" style="font-size:1.75rem;">${esc(pi.mostActivePostingMonth.month)}</div>
                    <div class="stat-label">Top Posting Month (${fmt(pi.mostActivePostingMonth.count)} uploads)</div>
                  </div>
                ` : ''}
              </div>

              ${pi.avgPerMonth !== null ? `
                <div class="note-chip anim-pop anim-d4">
                  Posting pace: ~<strong>${pi.avgPerMonth}</strong> posts/stories per active month in ${stats.year}.
                </div>
              ` : ''}

              ${gallery.length > 0 ? `
                <div class="local-gallery anim-pop anim-d5">
                  ${gallery.slice(0, 6).map((url) => `<img src="${url}" alt="Your 2026 Instagram post thumbnail">`).join('')}
                </div>
              ` : ''}
            </div>

            ${cardFooterHtml('Content Journey')}
          </div>
        `
      });
    }

    // 9. Bonus Card: Activity Rhythm (Weekday & Time-of-Day vibe)
    if (stats.rhythm) {
      const r = stats.rhythm;
      deck.push({
        id: 'activity-rhythm',
        backdrop: 'radial-gradient(circle at 20% 30%, #6a2be2, #1c1d54 55%, #090b1d)',
        render: () => `
          <div class="story-card theme-rhythm">
            <div class="geo geo-ring" style="width:280px;height:280px;top:15%;left:-110px;border-color:rgba(0,212,255,0.22);"></div>

            <div>
              <span class="card-kicker anim-pop">Your Clock</span>
              <h2 class="card-title anim-pop anim-d1">When you came alive.</h2>
              <p class="card-subtitle anim-pop anim-d2">Based on local timestamps in your ${stats.year} activity.</p>
            </div>

            <div class="card-body">
              <div class="stat-tile span-2 anim-pop anim-d2" style="background:linear-gradient(125deg,rgba(0,212,255,0.28),rgba(139,92,246,0.34));">
                <div class="stat-value" style="font-size:1.85rem;">${esc(r.peakPeriod.label)}</div>
                <div class="stat-label">${esc(r.peakPeriod.range)} &bull; Peak hour ${esc(r.peakHourLabel)}</div>
              </div>
              <div class="note-chip anim-pop anim-d3">
                Favorite day of the week: <strong>${esc(r.peakWeekday)}</strong> (${fmt(r.peakWeekdayCount)} recorded actions)
              </div>
              <div class="chart-wrap anim-pop anim-d4">
                <canvas class="js-weekday-chart" aria-label="Activity by day of the week"></canvas>
              </div>
            </div>

            ${cardFooterHtml('Activity Rhythm')}
          </div>
        `,
        onMount: (el) => {
          const canvas = el.querySelector('.js-weekday-chart');
          if (!canvas || typeof window.Chart !== 'function') return;
          const maxVal = Math.max(...r.weekdays.map((w) => w.count));
          const ch = new window.Chart(canvas.getContext('2d'), {
            type: 'bar',
            data: {
              labels: r.weekdays.map((w) => w.name),
              datasets: [{
                data: r.weekdays.map((w) => w.count),
                backgroundColor: r.weekdays.map((w) => (w.count === maxVal ? '#00d4ff' : 'rgba(255,255,255,0.35)')),
                borderRadius: 8,
                borderSkipped: false
              }]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              animation: { duration: 550 },
              plugins: { legend: { display: false } },
              scales: {
                x: { grid: { display: false }, ticks: { color: 'rgba(255,255,255,0.82)', font: { size: 10, weight: '600' } } },
                y: { display: false, beginAtZero: true }
              }
            }
          });
          activeCharts.push(ch);
        }
      });
    }

    // 10. Bonus Card: Story Interactions & Saved Posts
    if ((stats.storyInteractions && stats.storyInteractions.total > 0) || (stats.savedPosts && stats.savedPosts > 0)) {
      const si = stats.storyInteractions;
      const bd = si?.breakdown || {};
      deck.push({
        id: 'interactions-saved',
        backdrop: 'radial-gradient(circle at 30% 25%, #c6ff00, #3d6b00 50%, #007d73)',
        render: () => `
          <div class="story-card theme-extras">
            <div class="geo geo-grid"></div>
            <div>
              <span class="card-kicker anim-pop">Hidden Gems</span>
              <h2 class="card-title anim-pop anim-d1">Stories &amp; Saves</h2>
              <p class="card-subtitle anim-pop anim-d2">The little taps you left along the way.</p>
            </div>
            <div class="card-body">
              <div class="stat-bento">
                ${si && si.total > 0 ? `
                  <div class="stat-tile accent-lime span-2 anim-pop anim-d2">
                    <div class="stat-value" data-countup="${si.total}" data-final-text="${fmt(si.total)}">${fmt(si.total)}</div>
                    <div class="stat-label">Story Interactions</div>
                  </div>
                ` : ''}
                ${stats.savedPosts !== null && stats.savedPosts > 0 ? `
                  <div class="stat-tile ${!(si && si.total > 0) ? 'span-2 accent-lime' : ''} anim-pop anim-d3">
                    <div class="stat-value" data-countup="${stats.savedPosts}" data-final-text="${fmt(stats.savedPosts)}">${fmt(stats.savedPosts)}</div>
                    <div class="stat-label">Saved Posts</div>
                  </div>
                ` : ''}
                ${bd.likes > 0 ? `<div class="stat-tile anim-pop anim-d3"><div class="stat-value">${fmt(bd.likes)}</div><div class="stat-label">Story Likes</div></div>` : ''}
                ${bd.polls > 0 ? `<div class="stat-tile anim-pop anim-d4"><div class="stat-value">${fmt(bd.polls)}</div><div class="stat-label">Polls Voted</div></div>` : ''}
                ${bd.quizzes > 0 ? `<div class="stat-tile anim-pop anim-d4"><div class="stat-value">${fmt(bd.quizzes)}</div><div class="stat-label">Quizzes</div></div>` : ''}
                ${bd.questions > 0 ? `<div class="stat-tile anim-pop anim-d5"><div class="stat-value">${fmt(bd.questions)}</div><div class="stat-label">Questions</div></div>` : ''}
              </div>
            </div>
            ${cardFooterHtml('Extra Insights')}
          </div>
        `
      });
    }

    // 11. Your Year in Review (Full 12-Month Breakdown Chart + Heatmap Strip)
    if (stats.coverage.hasTimestampedYearData) {
      const maxMonth = Math.max(1, ...stats.monthlyActivity.map((m) => m.total));
      deck.push({
        id: 'year-in-review',
        backdrop: 'radial-gradient(circle at 70% 25%, #ff2e93, #1b1742 55%, #00d4ff)',
        render: () => `
          <div class="story-card theme-year">
            <div class="geo geo-blob" style="width:220px;height:220px;background:#ff2e93;top:-70px;right:-70px;"></div>
            <div>
              <span class="card-kicker anim-pop">Month by Month</span>
              <h2 class="card-title anim-pop anim-d1">Your ${stats.year} Timeline</h2>
              <p class="card-subtitle anim-pop anim-d2">${esc(stats.coverage.label)}</p>
            </div>

            <div class="card-body">
              <div class="chart-wrap tall anim-pop anim-d2">
                <canvas class="js-year-timeline-chart" aria-label="Full year 2026 monthly activity breakdown"></canvas>
              </div>
              <div class="month-heatmap anim-pop anim-d4">
                ${stats.monthlyActivity.map((m) => {
                  const intensity = m.total / maxMonth;
                  const bg = m.total === 0
                    ? 'rgba(255,255,255,0.05)'
                    : intensity > 0.72
                      ? 'rgba(198,255,0,0.85)'
                      : intensity > 0.42
                        ? 'rgba(255,46,147,0.72)'
                        : 'rgba(139,92,246,0.55)';
                  const fg = intensity > 0.72 ? '#0b0b12' : '#ffffff';
                  return `<div class="heat-cell" style="background:${bg};color:${fg};">${m.shortName}<span>${fmt(m.total)}</span></div>`;
                }).join('')}
              </div>
            </div>

            ${cardFooterHtml(`${stats.year} Breakdown`)}
          </div>
        `,
        onMount: (el) => {
          const canvas = el.querySelector('.js-year-timeline-chart');
          if (!canvas || typeof window.Chart !== 'function') return;
          const labels = stats.monthlyActivity.map((m) => m.shortName);
          const ch = new window.Chart(canvas.getContext('2d'), {
            type: 'bar',
            data: {
              labels,
              datasets: [
                { label: 'Likes', data: stats.monthlyActivity.map((m) => m.likes), backgroundColor: '#ff2e93', borderRadius: 3 },
                { label: 'DMs', data: stats.monthlyActivity.map((m) => m.messages), backgroundColor: '#00d4ff', borderRadius: 3 },
                { label: 'Comments', data: stats.monthlyActivity.map((m) => m.comments), backgroundColor: '#ffbe0b', borderRadius: 3 },
                { label: 'Posts/Stories', data: stats.monthlyActivity.map((m) => m.posts + m.reels + m.stories), backgroundColor: '#c6ff00', borderRadius: 3 }
              ]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              animation: { duration: 650 },
              plugins: {
                legend: {
                  position: 'bottom',
                  labels: { color: 'rgba(255,255,255,0.82)', boxWidth: 9, boxHeight: 9, font: { size: 9 } }
                }
              },
              scales: {
                x: { stacked: true, grid: { display: false }, ticks: { color: 'rgba(255,255,255,0.78)', font: { size: 9 } } },
                y: { stacked: true, display: false, beginAtZero: true }
              }
            }
          });
          activeCharts.push(ch);
        }
      });
    }

    // 12. The Final Summary Card (always included)
    const standout = pickStandoutStat(stats);
    deck.push({
      id: 'final-summary',
      backdrop: 'radial-gradient(circle at 20% 20%, #ff2e93, #5e22d4 52%, #c6ff00)',
      render: () => `
        <div class="story-card theme-final">
          <div class="geo geo-ring" style="width:280px;height:280px;top:-90px;left:-90px;border-color:rgba(198,255,0,0.3);"></div>
          <div class="geo geo-blob" style="width:190px;height:190px;background:#ff2e93;bottom:-40px;right:-40px;"></div>

          <div>
            <span class="card-kicker anim-pop">That’s a Wrap</span>
            <h2 class="card-title card-title-xl anim-pop anim-d1">That was your ${stats.year}.</h2>
            <p class="card-subtitle anim-pop anim-d2">Thanks for making it unforgettable. Here’s your shareable snapshot.</p>
          </div>

          <div class="card-body">
            <div class="final-summary-grid">
              <div class="final-row anim-pop anim-d2">
                <div class="final-row-label">Instagram Personality</div>
                <div class="final-row-val">${stats.personality.emoji} ${esc(stats.personality.title)}</div>
              </div>
              <div class="final-row anim-pop anim-d3">
                <div class="final-row-label">${esc(standout.label)}</div>
                <div class="final-row-val">${esc(standout.value)}</div>
              </div>
              ${stats.mostActiveMonth ? `
                <div class="final-row anim-pop anim-d4">
                  <div class="final-row-label">Most Active Month</div>
                  <div class="final-row-val">${esc(stats.mostActiveMonth.month)} &middot; ${fmt(stats.mostActiveMonth.count)} actions</div>
                </div>
              ` : ''}
            </div>
            <div class="final-stamp anim-pop anim-d5">Made with InstaWrapped ${stats.year}</div>
            <p class="card-subtitle final-note anim-pop anim-d5" style="text-align:center;">
              Tap "Save Card" or "Share" below to post to your Story.
            </p>
          </div>

          ${cardFooterHtml('Your Instagram. Unwrapped.')}
        </div>
      `
    });

    return deck;
  }

  function pickStandoutStat(stats) {
    if (stats.totalLikesGiven !== null && stats.totalLikesGiven > 0) {
      return { label: 'Likes Given', value: `${fmt(stats.totalLikesGiven)} double-taps` };
    }
    if (stats.totalMessages !== null && stats.totalMessages > 0) {
      return { label: 'DM Messages Exchanged', value: `${fmt(stats.totalMessages)} messages` };
    }
    if (stats.totalComments !== null && stats.totalComments > 0) {
      return { label: 'Comments Made', value: `${fmt(stats.totalComments)} comments` };
    }
    if (stats.totalStories !== null && stats.totalStories > 0) {
      return { label: 'Stories Shared', value: `${fmt(stats.totalStories)} stories` };
    }
    if (stats.totalPosts !== null && stats.totalPosts > 0) {
      return { label: 'Posts & Reels Shared', value: `${fmt(stats.totalPosts)} uploads` };
    }
    if (stats.followerGrowth?.totalFollowers) {
      return { label: 'Followers Snapshot', value: `${fmt(stats.followerGrowth.totalFollowers)} followers` };
    }
    return { label: 'Recorded 2026 Actions', value: `${fmt(stats.totalEvents2026)} actions` };
  }

  /**
   * Animates count-up numbers when a slide becomes active.
   */
  function runCountUps(container) {
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    container.querySelectorAll('[data-countup]').forEach((el) => {
      const target = Number(el.getAttribute('data-countup'));
      if (!Number.isFinite(target) || target <= 0) return;
      const duration = 680;
      const start = performance.now();
      const tick = (now) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        const val = Math.round(eased * target);
        el.textContent = val.toLocaleString();
        if (progress < 1) requestAnimationFrame(tick);
        else el.textContent = target.toLocaleString();
      };
      requestAnimationFrame(tick);
    });
  }

  function renderProgress() {
    const bar = document.getElementById('storyProgress');
    if (!bar) return;
    bar.innerHTML = slides.map((_, idx) => {
      const cls = idx < currentIndex ? 'done' : idx === currentIndex ? 'active' : '';
      return `<div class="progress-seg ${cls}" data-slide-jump="${idx}" role="button" aria-label="Go to card ${idx + 1}"><div class="progress-seg-fill"></div></div>`;
    }).join('');

    bar.querySelectorAll('[data-slide-jump]').forEach((seg) => {
      seg.addEventListener('click', (e) => {
        e.stopPropagation();
        const target = Number(seg.getAttribute('data-slide-jump'));
        goTo(target);
      });
    });
  }

  function renderSlide(direction = 'next') {
    const host = document.getElementById('storySlideHost');
    const backdrop = document.getElementById('wrappedBackdrop');
    const counter = document.getElementById('slideCounter');
    const prevBtn = document.getElementById('prevSlideBtn');
    const nextBtn = document.getElementById('nextSlideBtn');
    const toggleNamesBtn = document.getElementById('toggleNamesBtn');

    if (!host || slides.length === 0) return;
    const slide = slides[currentIndex];

    destroyActiveCharts();
    host.innerHTML = slide.render();

    const cardEl = host.firstElementChild;
    if (cardEl) {
      cardEl.classList.add(direction === 'prev' ? 'enter-prev' : 'enter-next');
      if (typeof slide.onMount === 'function') slide.onMount(cardEl);
      runCountUps(cardEl);
    }

    if (backdrop) backdrop.style.background = slide.backdrop;
    if (counter) counter.textContent = `${currentIndex + 1} / ${slides.length}`;
    if (prevBtn) prevBtn.disabled = currentIndex === 0;
    if (nextBtn) nextBtn.disabled = currentIndex === slides.length - 1;
    if (toggleNamesBtn) {
      toggleNamesBtn.hidden = !slide.hasNames;
      toggleNamesBtn.setAttribute('aria-pressed', String(blurNames));
    }

    renderProgress();
  }

  function goTo(index) {
    if (index < 0 || index >= slides.length || index === currentIndex) return;
    const direction = index < currentIndex ? 'prev' : 'next';
    currentIndex = index;
    renderSlide(direction);
  }

  function next() {
    if (currentIndex < slides.length - 1) goTo(currentIndex + 1);
  }

  function prev() {
    if (currentIndex > 0) goTo(currentIndex - 1);
  }

  function restart() {
    currentIndex = 0;
    renderSlide('prev');
  }

  function toggleBlurNames() {
    blurNames = !blurNames;
    const btn = document.getElementById('toggleNamesBtn');
    if (btn) btn.setAttribute('aria-pressed', String(blurNames));
    const card = document.querySelector('#storySlideHost .story-card');
    if (card) card.classList.toggle('blur-names', blurNames);
    return blurNames;
  }

  function getActiveSlideElement() {
    return document.querySelector('#storySlideHost .story-card');
  }

  function getActiveSlideInfo() {
    return { index: currentIndex, slide: slides[currentIndex], blurNames };
  }

  function getSlides() {
    return slides;
  }

  /**
   * Renders a slide temporarily inside an offscreen container for bulk export.
   */
  async function renderSlideForExport(slide) {
    const tempWrap = document.createElement('div');
    tempWrap.style.position = 'fixed';
    tempWrap.style.left = '-12000px';
    tempWrap.style.top = '0';
    tempWrap.style.width = '360px';
    tempWrap.style.height = '640px';
    tempWrap.innerHTML = slide.render();
    const el = tempWrap.firstElementChild;
    if (blurNames) el.classList.add('blur-names');
    el.classList.add('export-mode');
    document.body.appendChild(tempWrap);

    let localCharts = [];
    if (typeof slide.onMount === 'function') {
      const before = activeCharts.length;
      slide.onMount(el);
      localCharts = activeCharts.splice(before);
    }

    // Wait for Chart.js canvases to paint
    await new Promise((r) => setTimeout(r, 80));

    return {
      element: el,
      destroy: () => {
        localCharts.forEach((c) => {
          try { c.destroy(); } catch { /* ignore */ }
        });
        tempWrap.remove();
      }
    };
  }

  /**
   * Populates the transparency modal explaining which files were detected.
   */
  function populateCoverageModal() {
    const body = document.getElementById('coverageModalBody');
    if (!body || !currentStats) return;

    const srcLabels = [
      ['followers', 'Followers list'],
      ['following', 'Following list'],
      ['unfollowed', 'Recently unfollowed'],
      ['posts', 'Posts'],
      ['reels', 'Reels'],
      ['stories', 'Stories'],
      ['comments', 'Comments made'],
      ['likedPosts', 'Liked posts'],
      ['likedComments', 'Liked comments'],
      ['storyInteractions', 'Story interactions'],
      ['savedPosts', 'Saved posts'],
      ['messages', 'DM metadata (counts only)']
    ];

    const warnings = currentStats.meta?.warnings || [];

    body.innerHTML = `
      <p><strong>Period covered:</strong> ${esc(currentStats.coverage.label)}</p>
      <p><strong>Files scanned:</strong> ${currentStats.meta?.matchedFiles ?? 0} relevant JSON files out of ${currentStats.meta?.totalJsonFiles ?? 0} JSON files in your archive.</p>
      <div class="source-grid">
        ${srcLabels.map(([key, label]) => {
          const found = Boolean(currentStats.sources?.[key]);
          return `
            <div class="source-row">
              <span>${esc(label)}</span>
              <span class="${found ? 'badge-ok' : 'badge-miss'}">${found ? 'Detected' : 'Not in export'}</span>
            </div>
          `;
        }).join('')}
      </div>
      <p style="font-size:0.84rem;opacity:0.8;">
        Privacy check: Message text, passwords, emails, and login details are never retained or displayed. All data lives solely in temporary browser memory.
      </p>
      ${warnings.length > 0 ? `
        <h3 style="font-size:0.95rem;margin:16px 0 6px;color:#ffbe0b;">Non-fatal parsing notes</h3>
        <ul class="warning-list">${warnings.slice(0, 8).map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
      ` : ''}
    `;
  }

  function initTouchSupport() {
    const frame = document.getElementById('storyFrame');
    if (!frame) return;
    frame.addEventListener('touchstart', (e) => {
      touchStartX = e.changedTouches[0]?.clientX ?? null;
    }, { passive: true });
    frame.addEventListener('touchend', (e) => {
      if (touchStartX === null) return;
      const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX;
      touchStartX = null;
      if (Math.abs(dx) > 48) {
        if (dx < 0) next();
        else prev();
      }
    }, { passive: true });
  }

  function mount(stats) {
    currentStats = stats;
    blurNames = false;
    slides = buildSlides(stats);
    currentIndex = 0;
    renderSlide('next');
    populateCoverageModal();
  }

  function clear() {
    destroyActiveCharts();
    currentStats = null;
    slides = [];
    currentIndex = 0;
    blurNames = false;
    const host = document.getElementById('storySlideHost');
    if (host) host.innerHTML = '';
    const bar = document.getElementById('storyProgress');
    if (bar) bar.innerHTML = '';
  }

  initTouchSupport();

  return {
    mount,
    clear,
    next,
    prev,
    goTo,
    restart,
    toggleBlurNames,
    getActiveSlideElement,
    getActiveSlideInfo,
    getSlides,
    renderSlideForExport
  };
})();
