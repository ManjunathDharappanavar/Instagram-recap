/* ============================================================
   InstaWrapped 2026 — Analytics Engine
   All missing statistics remain explicitly `null` (never fabricated).
   ============================================================ */

window.InstaWrapped = window.InstaWrapped || {};

window.InstaWrapped.analytics = (() => {
  const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function inYear(ts, year) {
    if (!Number.isFinite(ts)) return false;
    return new Date(ts).getFullYear() === year;
  }

  function localDateKey(ts) {
    const d = new Date(ts);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatFullDate(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return {
      weekday: WEEKDAYS[dt.getDay()],
      display: `${MONTH_NAMES[m - 1]} ${d}, ${y}`,
      shortDate: `${MONTH_SHORT[m - 1]} ${d}`
    };
  }

  /**
   * Determines whether the export has timestamps in the target year.
   * If a user exported only a snapshot (no 2026 timestamps at all), returns an empty list.
   */
  function collectYearEvents(data, year) {
    const events = [];

    const push = (ts, category) => {
      if (inYear(ts, year)) events.push({ ts, category });
    };

    data.posts.forEach((p) => push(p.timestamp, 'posts'));
    data.reels.forEach((r) => push(r.timestamp, 'reels'));
    data.stories.forEach((s) => push(s.timestamp, 'stories'));
    data.comments.forEach((c) => push(c.timestamp, 'comments'));
    data.likedPosts.forEach((l) => push(l.timestamp, 'likes'));
    data.likedComments.forEach((l) => push(l.timestamp, 'likes'));
    data.storyInteractions.forEach((si) => push(si.timestamp, 'storyInteractions'));
    data.savedPosts.forEach((sp) => push(sp.timestamp, 'saved'));
    data.following.forEach((f) => push(f.timestamp, 'following'));

    data.messageThreads.forEach((thread) => {
      thread.events.forEach((ev) => push(ev.timestamp, 'messages'));
    });

    return events;
  }

  function calculateTotalPosts(data, year) {
    if (!data.sources.posts && !data.sources.reels) return null;
    const postsWithTs = data.posts.filter((p) => p.timestamp !== null);
    const reelsWithTs = data.reels.filter((r) => r.timestamp !== null);
    const yearPosts = postsWithTs.filter((p) => inYear(p.timestamp, year)).length;
    const yearReels = reelsWithTs.filter((r) => inYear(r.timestamp, year)).length;

    // Only count untimestamped items if zero timestamped items exist
    const count = (postsWithTs.length > 0 || reelsWithTs.length > 0)
      ? yearPosts + yearReels
      : data.posts.length + data.reels.length;

    return count;
  }

  function calculateTotalReels(data, year) {
    if (!data.sources.reels && data.reels.length === 0) return null;
    const withTs = data.reels.filter((r) => r.timestamp !== null);
    return withTs.length > 0 ? withTs.filter((r) => inYear(r.timestamp, year)).length : data.reels.length;
  }

  function calculateTotalStories(data, year) {
    if (!data.sources.stories) return null;
    const withTs = data.stories.filter((s) => s.timestamp !== null);
    return withTs.length > 0 ? withTs.filter((s) => inYear(s.timestamp, year)).length : data.stories.length;
  }

  function calculateTotalComments(data, year) {
    if (!data.sources.comments) return null;
    const withTs = data.comments.filter((c) => c.timestamp !== null);
    return withTs.length > 0 ? withTs.filter((c) => inYear(c.timestamp, year)).length : data.comments.length;
  }

  function calculateTotalLikesGiven(data, year) {
    if (!data.sources.likedPosts && !data.sources.likedComments) return null;
    const postLikesTs = data.likedPosts.filter((l) => l.timestamp !== null);
    const commentLikesTs = data.likedComments.filter((l) => l.timestamp !== null);
    const postLikes = postLikesTs.length > 0
      ? postLikesTs.filter((l) => inYear(l.timestamp, year)).length
      : data.likedPosts.length;
    const commentLikes = commentLikesTs.length > 0
      ? commentLikesTs.filter((l) => inYear(l.timestamp, year)).length
      : data.likedComments.length;
    return postLikes + commentLikes;
  }

  function calculateTotalMessages(data, year) {
    if (!data.sources.messages) return null;
    let count = 0;
    for (const thread of data.messageThreads) {
      for (const ev of thread.events) {
        if (inYear(ev.timestamp, year)) count += 1;
      }
    }
    return count;
  }

  function calculateStoryInteractions(data, year) {
    if (!data.sources.storyInteractions) return null;
    const withTs = data.storyInteractions.filter((si) => si.timestamp !== null);
    const filtered = withTs.length > 0 ? withTs.filter((si) => inYear(si.timestamp, year)) : data.storyInteractions;
    const breakdown = { likes: 0, polls: 0, quizzes: 0, sliders: 0, questions: 0, other: 0 };
    for (const item of filtered) {
      if (item.category === 'story_likes') breakdown.likes += 1;
      else if (item.category === 'story_polls') breakdown.polls += 1;
      else if (item.category === 'story_quizzes') breakdown.quizzes += 1;
      else if (item.category === 'story_sliders') breakdown.sliders += 1;
      else if (item.category === 'story_questions') breakdown.questions += 1;
      else breakdown.other += 1;
    }
    return { total: filtered.length, breakdown };
  }

  function calculateSavedPosts(data, year) {
    if (!data.sources.savedPosts) return null;
    const withTs = data.savedPosts.filter((sp) => sp.timestamp !== null);
    return withTs.length > 0 ? withTs.filter((sp) => inYear(sp.timestamp, year)).length : data.savedPosts.length;
  }

  /**
   * Carefully distinguishes total follower snapshot vs. new followers timestamped in 2026.
   */
  function calculateFollowerGrowth(data, year) {
    if (!data.sources.followers) return null;
    const totalFollowers = data.followers.length;
    const withTs = data.followers.filter((f) => f.timestamp !== null);
    const newFollowersInYear = withTs.length > 0
      ? withTs.filter((f) => inYear(f.timestamp, year)).length
      : null;

    return {
      totalFollowers,
      newFollowersInYear,
      hasTimestamps: withTs.length > 0
    };
  }

  function calculateFollowingActivity(data, year) {
    const hasFollowing = data.sources.following;
    const hasUnfollowed = data.sources.unfollowed;
    if (!hasFollowing && !hasUnfollowed) return null;

    let totalFollowing = hasFollowing ? data.following.length : null;
    let followedInYear = null;
    if (hasFollowing) {
      const withTs = data.following.filter((f) => f.timestamp !== null);
      if (withTs.length > 0) {
        followedInYear = withTs.filter((f) => inYear(f.timestamp, year)).length;
      }
    }

    let unfollowedInYear = null;
    if (hasUnfollowed) {
      const withTs = data.unfollowed.filter((u) => u.timestamp !== null);
      unfollowedInYear = withTs.length > 0
        ? withTs.filter((u) => inYear(u.timestamp, year)).length
        : data.unfollowed.length;
    }

    return {
      totalFollowing,
      followedInYear,
      unfollowedInYear
    };
  }

  function calculateMonthlyActivity(events) {
    const months = MONTH_NAMES.map((name, index) => ({
      index,
      name,
      shortName: MONTH_SHORT[index],
      total: 0,
      posts: 0,
      reels: 0,
      stories: 0,
      comments: 0,
      likes: 0,
      messages: 0,
      storyInteractions: 0,
      saved: 0,
      following: 0
    }));

    for (const ev of events) {
      const m = new Date(ev.ts).getMonth();
      if (m < 0 || m > 11) continue;
      months[m].total += 1;
      if (months[m][ev.category] !== undefined) {
        months[m][ev.category] += 1;
      }
    }
    return months;
  }

  function calculateDailyActivity(events) {
    const map = new Map();
    for (const ev of events) {
      const key = localDateKey(ev.ts);
      if (!map.has(key)) {
        map.set(key, {
          dateKey: key,
          total: 0,
          likes: 0,
          comments: 0,
          posts: 0,
          reels: 0,
          stories: 0,
          messages: 0,
          storyInteractions: 0,
          saved: 0,
          following: 0
        });
      }
      const bucket = map.get(key);
      bucket.total += 1;
      if (bucket[ev.category] !== undefined) bucket[ev.category] += 1;
    }
    return [...map.values()].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }

  function calculateMostActiveMonth(monthlyActivity) {
    if (!Array.isArray(monthlyActivity) || monthlyActivity.length === 0) return null;
    const peak = monthlyActivity.reduce((best, cur) => (cur.total > best.total ? cur : best), monthlyActivity[0]);
    if (peak.total === 0) return null;
    return {
      index: peak.index,
      month: peak.name,
      shortName: peak.shortName,
      count: peak.total
    };
  }

  function calculateMostActiveDay(dailyActivity) {
    if (!Array.isArray(dailyActivity) || dailyActivity.length === 0) return null;
    const peak = dailyActivity.reduce((best, cur) => (cur.total > best.total ? cur : best), dailyActivity[0]);
    if (peak.total === 0) return null;
    const formatted = formatFullDate(peak.dateKey);
    return {
      dateKey: peak.dateKey,
      weekday: formatted.weekday,
      displayDate: formatted.display,
      shortDate: formatted.shortDate,
      count: peak.total,
      breakdown: {
        likes: peak.likes,
        comments: peak.comments,
        posts: peak.posts + peak.reels,
        stories: peak.stories,
        messages: peak.messages,
        storyInteractions: peak.storyInteractions
      }
    };
  }

  /**
   * Computes activity rhythm (weekday + hour-of-day distribution) from timestamps.
   */
  function calculateRhythm(events) {
    if (events.length < 10) return null;
    const weekdays = Array(7).fill(0);
    const hours = Array(24).fill(0);

    for (const ev of events) {
      const dt = new Date(ev.ts);
      weekdays[dt.getDay()] += 1;
      hours[dt.getHours()] += 1;
    }

    const peakDayIdx = weekdays.indexOf(Math.max(...weekdays));
    const peakHour = hours.indexOf(Math.max(...hours));

    const buckets = [
      { label: 'Morning Bird', range: '6 AM – 11 AM', count: hours.slice(6, 12).reduce((a, b) => a + b, 0) },
      { label: 'Afternoon Scroller', range: '12 PM – 5 PM', count: hours.slice(12, 18).reduce((a, b) => a + b, 0) },
      { label: 'Prime-Time Active', range: '6 PM – 10 PM', count: hours.slice(18, 23).reduce((a, b) => a + b, 0) },
      { label: 'Late-Night Owl', range: '11 PM – 5 AM', count: hours[23] + hours.slice(0, 6).reduce((a, b) => a + b, 0) }
    ];
    const peakPeriod = buckets.reduce((best, cur) => (cur.count > best.count ? cur : best), buckets[0]);

    return {
      peakWeekday: WEEKDAYS[peakDayIdx],
      peakWeekdayCount: weekdays[peakDayIdx],
      peakHour,
      peakHourLabel: formatHour(peakHour),
      peakPeriod,
      weekdays: WEEKDAYS.map((name, i) => ({ name: name.slice(0, 3), count: weekdays[i] })),
      hours
    };
  }

  function formatHour(h) {
    if (h === 0) return '12 AM';
    if (h === 12) return '12 PM';
    return h < 12 ? `${h} AM` : `${h - 12} PM`;
  }

  /**
   * Computes top interacted accounts across comments, likes, and DM message counts.
   * For DMs, we never expose message text — only exchange counts.
   */
  function calculateTopInteractions(data, year) {
    const accounts = new Map();
    const ensure = (name) => {
      const key = name.toLowerCase();
      if (!accounts.has(key)) {
        accounts.set(key, {
          name,
          likes: 0,
          comments: 0,
          messages: 0,
          total: 0
        });
      }
      return accounts.get(key);
    };

    // Likes given
    for (const item of data.likedPosts) {
      if (!item.account) continue;
      if (item.timestamp !== null && !inYear(item.timestamp, year)) continue;
      const entry = ensure(item.account);
      entry.likes += 1;
      entry.total += 1;
    }

    // Comments made
    for (const item of data.comments) {
      if (!item.account) continue;
      if (item.timestamp !== null && !inYear(item.timestamp, year)) continue;
      const entry = ensure(item.account);
      entry.comments += 1;
      entry.total += 1;
    }

    // Direct message threads (1-on-1 threads only for clean ranking)
    for (const thread of data.messageThreads) {
      if (thread.isGroup || !thread.threadTitle) continue;
      const yearMsgCount = thread.events.filter((ev) => inYear(ev.timestamp, year)).length;
      if (yearMsgCount === 0) continue;
      const entry = ensure(thread.threadTitle);
      entry.messages += yearMsgCount;
      entry.total += yearMsgCount;
    }

    const ranked = [...accounts.values()]
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    return ranked;
  }

  function calculatePostingInsights(data, year) {
    const postsWithTs = data.posts.filter((p) => inYear(p.timestamp, year));
    const reelsWithTs = data.reels.filter((r) => inYear(r.timestamp, year));
    const storiesWithTs = data.stories.filter((s) => inYear(s.timestamp, year));
    const allPublished = [...postsWithTs, ...reelsWithTs, ...storiesWithTs];

    if (allPublished.length === 0 && !data.sources.posts && !data.sources.stories) return null;

    const monthlyPosting = Array(12).fill(0);
    allPublished.forEach((item) => {
      monthlyPosting[new Date(item.timestamp).getMonth()] += 1;
    });

    const maxMonthCount = Math.max(...monthlyPosting);
    const mostActivePostingMonth = maxMonthCount > 0
      ? { month: MONTH_NAMES[monthlyPosting.indexOf(maxMonthCount)], count: maxMonthCount }
      : null;

    const totalPublished = allPublished.length;
    const monthsWithActivity = monthlyPosting.filter((c) => c > 0).length || 1;
    const avgPerMonth = totalPublished > 0 ? Number((totalPublished / monthsWithActivity).toFixed(1)) : 0;

    return {
      totalPosts: data.sources.posts || data.sources.reels ? postsWithTs.length + reelsWithTs.length : null,
      onlyPosts: data.sources.posts ? postsWithTs.length : null,
      onlyReels: data.sources.reels ? reelsWithTs.length : null,
      totalStories: data.sources.stories ? storiesWithTs.length : null,
      mostActivePostingMonth,
      avgPerMonth: totalPublished > 0 ? avgPerMonth : null,
      monthlyPosting
    };
  }

  /**
   * Computes date coverage so partial-year exports are honestly labeled.
   */
  function calculateCoverage(events, year) {
    if (events.length === 0) {
      return {
        hasTimestampedYearData: false,
        isFullYear: false,
        earliestDate: null,
        latestDate: null,
        activeMonthsCount: 0,
        label: 'Snapshot data (no 2026 timestamps found)'
      };
    }

    let minTs = events[0].ts;
    let maxTs = events[0].ts;
    const monthSet = new Set();

    for (const ev of events) {
      if (ev.ts < minTs) minTs = ev.ts;
      if (ev.ts > maxTs) maxTs = ev.ts;
      monthSet.add(new Date(ev.ts).getMonth());
    }

    const startD = new Date(minTs);
    const endD = new Date(maxTs);
    const startLabel = `${MONTH_SHORT[startD.getMonth()]} ${startD.getDate()}`;
    const endLabel = `${MONTH_SHORT[endD.getMonth()]} ${endD.getDate()}, ${year}`;
    const isFullYear = monthSet.size >= 11 || (startD.getMonth() === 0 && endD.getMonth() === 11);

    return {
      hasTimestampedYearData: true,
      isFullYear,
      earliestDate: minTs,
      latestDate: maxTs,
      activeMonthsCount: monthSet.size,
      label: isFullYear ? `Full Year ${year} (${monthSet.size} active months)` : `${startLabel} – ${endLabel} (partial year)`
    };
  }

  /**
   * Transparent, rule-based Instagram Personality classification.
   * Always includes concrete reasons citing the user's real numbers.
   */
  function generateInstagramPersonality(stats) {
    const posts = stats.totalPosts ?? 0;
    const stories = stats.totalStories ?? 0;
    const comments = stats.totalComments ?? 0;
    const likes = stats.totalLikesGiven ?? 0;
    const messages = stats.totalMessages ?? 0;
    const totalActivity = stats.totalEvents2026 ?? 0;
    const reasons = [];

    // 1. Story Addict
    if (stories >= 40 && stories >= posts * 2.5) {
      reasons.push(`You posted ${stories.toLocaleString()} stories vs. ${posts.toLocaleString()} feed posts/reels.`);
      if (stats.mostActiveMonth) reasons.push(`Your peak month was ${stats.mostActiveMonth.month} (${stats.mostActiveMonth.count.toLocaleString()} actions).`);
      return {
        title: 'The Story Addict',
        emoji: '📸',
        tagline: 'Your life happened in 24-hour chapters.',
        description: 'You preferred real-time updates over curated grid perfection. If something happened in 2026, your close circle heard about it first.',
        reasons
      };
    }

    // 2. Content Creator
    if (posts >= 20 && (posts >= comments * 0.4 || posts + stories >= 60)) {
      reasons.push(`You shared ${posts.toLocaleString()} posts/reels in ${stats.year}.`);
      if (stories > 0) reasons.push(`Plus ${stories.toLocaleString()} stories keeping your feed alive.`);
      return {
        title: 'The Content Creator',
        emoji: '🎬',
        tagline: 'Main character energy, published consistently.',
        description: 'You didn’t just scroll — you built, posted, and documented your year. The grid saw you showing up again and again.',
        reasons
      };
    }

    // 3. Social Butterfly (strong DM + interaction balance)
    if (messages >= 300 || (comments >= 60 && messages >= 100)) {
      if (messages > 0) reasons.push(`You exchanged ${messages.toLocaleString()} DM messages in ${stats.year}.`);
      if (comments > 0) reasons.push(`You dropped ${comments.toLocaleString()} comments keeping conversations going.`);
      return {
        title: 'The Social Butterfly',
        emoji: '🦋',
        tagline: 'Always in the chat, never out of the loop.',
        description: 'Instagram was your digital hangout spot. Between DMs, replies, and comment threads, your year ran on real connections.',
        reasons
      };
    }

    // 4. Conversation Starter
    if (comments >= 35 && comments >= likes * 0.12) {
      reasons.push(`You left ${comments.toLocaleString()} comments in ${stats.year}.`);
      if (likes > 0) reasons.push(`That’s roughly 1 comment for every ${Math.max(1, Math.round(likes / comments))} likes.`);
      return {
        title: 'The Conversation Starter',
        emoji: '💬',
        tagline: 'Never just a double-tap — always a hot take.',
        description: 'While others scrolled quietly, you jumped into the comments to hype friends up, ask questions, and spark banter.',
        reasons
      };
    }

    // 5. Silent Observer
    if (likes >= 100 && comments <= Math.max(20, likes * 0.05) && posts <= 12) {
      reasons.push(`You gave ${likes.toLocaleString()} likes while keeping posts (${posts}) and comments (${comments}) low-key.`);
      reasons.push('Quiet appreciation was your signature move.');
      return {
        title: 'The Silent Observer',
        emoji: '👀',
        tagline: 'Mysterious energy, generous double-taps.',
        description: 'You saw everything, appreciated the best moments with a heart, and stayed effortlessly low-profile all year.',
        reasons
      };
    }

    // 6. Digital Ghost (very low recorded activity)
    if (totalActivity > 0 && totalActivity < 40) {
      reasons.push(`Only ${totalActivity.toLocaleString()} recorded actions in ${stats.year} inside your export.`);
      reasons.push('Real-life memories > screen time.');
      return {
        title: 'The Digital Ghost',
        emoji: '👻',
        tagline: 'Offline, unbothered, thriving.',
        description: 'You kept Instagram light in 2026 — popping in only when it mattered. Honestly? Respect.',
        reasons
      };
    }

    // 7. Default balanced persona: The Explorer
    if (totalActivity > 0) {
      reasons.push(`You recorded ${totalActivity.toLocaleString()} total actions across your available ${stats.year} data.`);
    }
    if (stats.followingActivity?.followedInYear) {
      reasons.push(`You discovered and followed ${stats.followingActivity.followedInYear.toLocaleString()} accounts in ${stats.year}.`);
    }
    if (reasons.length === 0) {
      reasons.push('Classified from the activity categories available in your export ZIP.');
    }

    return {
      title: 'The Explorer',
      emoji: '🧭',
      tagline: 'Curated tastes across every corner of the feed.',
      description: 'You balanced browsing, liking, following, and staying connected — always finding the next great corner of Instagram.',
      reasons
    };
  }

  /**
   * Main analysis pipeline producing a structured object consumed by wrapped.js.
   */
  function analyzeInstagramData(parsedData, year = 2026) {
    const events = collectYearEvents(parsedData, year);
    const monthlyActivity = calculateMonthlyActivity(events);
    const dailyActivity = calculateDailyActivity(events);

    const totalPosts = calculateTotalPosts(parsedData, year);
    const totalReels = calculateTotalReels(parsedData, year);
    const totalStories = calculateTotalStories(parsedData, year);
    const totalComments = calculateTotalComments(parsedData, year);
    const totalLikesGiven = calculateTotalLikesGiven(parsedData, year);
    const totalMessages = calculateTotalMessages(parsedData, year);
    const storyInteractions = calculateStoryInteractions(parsedData, year);
    const savedPosts = calculateSavedPosts(parsedData, year);
    const followerGrowth = calculateFollowerGrowth(parsedData, year);
    const followingActivity = calculateFollowingActivity(parsedData, year);
    const mostActiveMonth = calculateMostActiveMonth(monthlyActivity);
    const mostActiveDay = calculateMostActiveDay(dailyActivity);
    const topInteractions = calculateTopInteractions(parsedData, year);
    const postingInsights = calculatePostingInsights(parsedData, year);
    const rhythm = calculateRhythm(events);
    const coverage = calculateCoverage(events, year);

    const stats = {
      year,
      totalEvents2026: events.length,
      totalPosts,
      totalReels,
      totalStories,
      totalComments,
      totalLikesGiven,
      totalMessages,
      storyInteractions,
      savedPosts,
      followerGrowth,
      followingActivity,
      mostActiveMonth,
      mostActiveDay,
      monthlyActivity,
      dailyActivity,
      topInteractions,
      postingInsights,
      rhythm,
      coverage,
      mediaPreviewUrls: parsedData.mediaPreviewUrls || [],
      sources: parsedData.sources,
      meta: parsedData.meta,
      personality: null
    };

    stats.personality = generateInstagramPersonality(stats);
    return stats;
  }

  return {
    calculateTotalPosts,
    calculateTotalStories,
    calculateTotalComments,
    calculateTotalLikesGiven,
    calculateFollowerGrowth,
    calculateFollowingActivity,
    calculateMonthlyActivity,
    calculateDailyActivity,
    calculateMostActiveDay,
    calculateMostActiveMonth,
    calculateTopInteractions,
    generateInstagramPersonality,
    analyzeInstagramData
  };
})();
