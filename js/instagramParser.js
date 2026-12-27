/* ============================================================
   InstaWrapped 2026 — Flexible Instagram Export Parser
   Privacy: Zero message text, passwords, emails, or user profile
   fields are retained. All processing happens strictly in memory.
   ============================================================ */

window.InstaWrapped = window.InstaWrapped || {};

window.InstaWrapped.instagramParser = (() => {
  const MAX_MEDIA_PREVIEWS = 6;
  const MIN_VALID_UNIX_SEC = 1262304000; // 2010-01-01
  const MAX_VALID_UNIX_SEC = 2208988800; // 2040-01-01

  const textDecoder = typeof TextDecoder === 'function' ? new TextDecoder('utf-8', { fatal: false }) : null;

  /**
   * Yields back to the event loop so large archives never freeze the browser UI.
   */
  function yieldToBrowser() {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  /**
   * Instagram exports notoriously store UTF-8 bytes as Latin-1 escape sequences
   * (e.g., emojis and accented names). This restores clean Unicode text.
   */
  function fixInstagramEncoding(str) {
    if (typeof str !== 'string' || !str) return '';
    // Fast-path: pure ASCII strings do not need re-decoding
    if (/^[\x00-\x7F]*$/.test(str)) return str;
    // Only attempt Latin-1 -> UTF-8 decode if all code points fit in a byte (<= 0xFF)
    let allLatin1 = true;
    for (let i = 0; i < str.length; i++) {
      if (str.charCodeAt(i) > 255) {
        allLatin1 = false;
        break;
      }
    }
    if (!allLatin1 || !textDecoder) return str;
    try {
      const bytes = new Uint8Array(str.length);
      for (let i = 0; i < str.length; i++) {
        bytes[i] = str.charCodeAt(i);
      }
      const decoded = textDecoder.decode(bytes);
      return decoded.includes('\uFFFD') ? str : decoded;
    } catch {
      return str;
    }
  }

  /**
   * Safely normalizes a timestamp (Unix seconds, Unix milliseconds, or ISO string)
   * into a Unix millisecond number, or returns null when invalid/missing.
   */
  function parseTimestampMs(raw) {
    if (raw === null || raw === undefined || raw === '') return null;

    if (typeof raw === 'number' && Number.isFinite(raw)) {
      // Milliseconds (13+ digits)
      if (raw >= MIN_VALID_UNIX_SEC * 1000 && raw <= MAX_VALID_UNIX_SEC * 1000) {
        return Math.round(raw);
      }
      // Seconds (10 digits)
      if (raw >= MIN_VALID_UNIX_SEC && raw <= MAX_VALID_UNIX_SEC) {
        return Math.round(raw * 1000);
      }
      return null;
    }

    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (/^\d{10,13}$/.test(trimmed)) {
        return parseTimestampMs(Number(trimmed));
      }
      const parsed = Date.parse(trimmed);
      if (Number.isFinite(parsed)) {
        return parseTimestampMs(parsed);
      }
    }

    return null;
  }

  /**
   * Extracts a normalized account handle/label cleanly, ignoring empty placeholders.
   */
  function cleanAccountName(raw) {
    if (typeof raw !== 'string') return null;
    const fixed = fixInstagramEncoding(raw).trim().replace(/^@/, '');
    if (!fixed || fixed.length > 80) return null;
    // Ignore Instagram system placeholder names
    const lower = fixed.toLowerCase();
    if (lower === 'instagram user' || lower === 'facebook user' || lower === 'unknown') return null;
    return fixed;
  }

  /**
   * Safely parses JSON string without throwing.
   */
  function safeJsonParse(text) {
    try {
      return { ok: true, value: JSON.parse(text) };
    } catch {
      return { ok: false, value: null };
    }
  }

  /**
   * Helper to pull string_list_data entries across Meta relationship/like exports.
   */
  function extractStringListEntries(container) {
    const results = [];
    const items = Array.isArray(container) ? container : [];

    for (const item of items) {
      if (!item) continue;

      // Legacy tuple format: ["2026-05-03T11:05:00Z", "account_name"]
      if (Array.isArray(item)) {
        const ts = parseTimestampMs(item[0]);
        const acct = cleanAccountName(item[1]);
        if (ts !== null || acct) results.push({ account: acct, timestamp: ts });
        continue;
      }

      if (typeof item !== 'object') continue;
      const titleName = cleanAccountName(item.title);
      const list = Array.isArray(item.string_list_data) ? item.string_list_data : null;

      if (list && list.length > 0) {
        for (const sub of list) {
          if (!sub || typeof sub !== 'object') continue;
          results.push({
            account: cleanAccountName(sub.value) || titleName,
            timestamp: parseTimestampMs(sub.timestamp)
          });
        }
      } else if (item.string_map_data && typeof item.string_map_data === 'object') {
        // Modern Meta format used in saved_posts.json & similar exports
        const smd = item.string_map_data;
        const savedField = smd['Saved on'] || smd['Time'] || smd['Timestamp'] || Object.values(smd).find((v) => v && v.timestamp !== undefined);
        const ts = parseTimestampMs(savedField?.timestamp);
        if (titleName || ts !== null) {
          results.push({ account: titleName, timestamp: ts });
        }
      } else {
        const ts = parseTimestampMs(item.timestamp ?? item.creation_timestamp ?? item.taken_at);
        if (titleName || ts !== null) {
          results.push({ account: titleName, timestamp: ts });
        }
      }
    }
    return results;
  }

  /**
   * Extracts comments safely without retaining the full comment text.
   * Only keeps target account (media owner) and timestamp.
   */
  function extractComments(json) {
    const out = [];
    const list = Array.isArray(json)
      ? json
      : (json?.comments_media_comments || json?.media_comments || json?.comments_reels_comments || json?.media_comments_data || []);

    if (!Array.isArray(list)) return out;

    for (const entry of list) {
      if (!entry || typeof entry !== 'object') continue;

      // Legacy format: ["2026-03-01T...", "comment text", "author"]
      if (Array.isArray(entry)) {
        const ts = parseTimestampMs(entry[0]);
        const acct = cleanAccountName(entry[2]);
        if (ts !== null || acct) out.push({ account: acct, timestamp: ts });
        continue;
      }

      // Modern Meta Accounts Center format
      const smd = entry.string_map_data;
      if (smd && typeof smd === 'object') {
        const ownerField = smd['Media Owner'] || smd.media_owner || smd['Owner'] || smd['Author'];
        const timeField = smd['Time'] || smd['Timestamp'] || smd.time || smd.timestamp;
        const commentField = smd['Comment'] || smd.comment;

        const ts = parseTimestampMs(timeField?.timestamp ?? commentField?.timestamp ?? entry.timestamp);
        const acct = cleanAccountName(ownerField?.value ?? entry.title);
        if (ts !== null || acct) out.push({ account: acct, timestamp: ts });
        continue;
      }

      // Alternative string_list_data format
      if (Array.isArray(entry.string_list_data)) {
        for (const sub of entry.string_list_data) {
          const ts = parseTimestampMs(sub?.timestamp);
          const acct = cleanAccountName(entry.title || sub?.media_owner);
          if (ts !== null || acct) out.push({ account: acct, timestamp: ts });
        }
        continue;
      }

      // Fallback object
      const ts = parseTimestampMs(entry.timestamp ?? entry.creation_timestamp);
      const acct = cleanAccountName(entry.media_owner || entry.title);
      if (ts !== null || acct) out.push({ account: acct, timestamp: ts });
    }
    return out;
  }

  /**
   * Extracts post/reel/story timestamps and optional media file URI.
   */
  function extractMediaItems(json, typeHint) {
    const out = [];

    const pushItem = (rawItem, inferredType) => {
      if (!rawItem || typeof rawItem !== 'object') return;
      const ts = parseTimestampMs(
        rawItem.creation_timestamp ??
        rawItem.taken_at ??
        rawItem.timestamp ??
        rawItem.media?.[0]?.creation_timestamp
      );
      const uri = rawItem.uri || rawItem.path || rawItem.media?.[0]?.uri || null;
      const isVideo = typeof uri === 'string' && /\.(mp4|mov|webm)$/i.test(uri);
      out.push({
        type: inferredType || (isVideo ? 'video' : 'post'),
        timestamp: ts,
        uri: typeof uri === 'string' ? uri : null
      });
    };

    if (Array.isArray(json)) {
      for (const item of json) {
        if (item && Array.isArray(item.media) && item.media.length > 0 && !item.creation_timestamp) {
          // Carousel or grouped post counts as 1 post using first media item's timestamp
          const first = item.media[0];
          const ts = parseTimestampMs(first?.creation_timestamp ?? item.creation_timestamp);
          const uri = first?.uri || null;
          out.push({ type: typeHint, timestamp: ts, uri: typeof uri === 'string' ? uri : null });
        } else {
          pushItem(item, typeHint);
        }
      }
      return out;
    }

    if (json && typeof json === 'object') {
      // Wrapper keys used across Meta JSON exports
      const candidates = [
        ['ig_stories', 'story'],
        ['ig_reels_media', 'reel'],
        ['ig_profile_media', 'post'],
        ['ig_other_media', 'post'],
        ['photos', 'post'],
        ['videos', 'reel'],
        ['stories', 'story'],
        ['reels', 'reel'],
        ['direct', 'direct']
      ];

      let matched = false;
      for (const [key, itemType] of candidates) {
        if (Array.isArray(json[key])) {
          matched = true;
          if (itemType === 'direct') continue;
          for (const item of json[key]) {
            if (item && Array.isArray(item.media) && item.media.length > 0 && !item.creation_timestamp) {
              const first = item.media[0];
              out.push({
                type: itemType,
                timestamp: parseTimestampMs(first?.creation_timestamp ?? item.creation_timestamp),
                uri: typeof first?.uri === 'string' ? first.uri : null
              });
            } else {
              pushItem(item, itemType);
            }
          }
        }
      }

      if (!matched) {
        // Generic array search for single top-level array
        const values = Object.values(json);
        for (const v of values) {
          if (Array.isArray(v) && v.length > 0 && typeof v[0] === 'object') {
            for (const item of v) pushItem(item, typeHint);
            break;
          }
        }
      }
    }

    return out;
  }

  /**
   * Extracts message METADATA ONLY.
   * CRITICAL PRIVACY: Message text (`content`), attachments, reactions text,
   * audio, photos, and shared links are immediately dropped and never stored.
   */
  function extractMessageMetadata(json) {
    if (!json || typeof json !== 'object' || !Array.isArray(json.messages)) {
      return null;
    }

    const participants = Array.isArray(json.participants)
      ? json.participants.map((p) => cleanAccountName(p?.name)).filter(Boolean)
      : [];

    const isGroup = participants.length > 2;
    const threadTitle = cleanAccountName(json.title) || (participants.length === 1 ? participants[0] : null);
    const events = [];

    // Count sender frequency to identify the conversation partner (never exposing user's own text)
    for (const msg of json.messages) {
      if (!msg || typeof msg !== 'object') continue;
      // Ignore system/unsent empty placeholders without timestamps
      const ts = parseTimestampMs(msg.timestamp_ms ?? msg.timestamp);
      if (ts === null) continue;
      const sender = cleanAccountName(msg.sender_name);
      events.push({ timestamp: ts, sender });
    }

    return {
      isGroup,
      threadTitle,
      participants,
      events
    };
  }

  /**
   * Extracts story interaction counts (story likes, polls, emoji sliders, quizzes, questions).
   */
  function extractStoryInteractions(json, category) {
    const out = [];
    const extractFromArray = (arr) => {
      if (!Array.isArray(arr)) return;
      for (const item of arr) {
        if (!item || typeof item !== 'object') continue;
        const list = Array.isArray(item.string_list_data) ? item.string_list_data : null;
        if (list && list.length > 0) {
          for (const sub of list) {
            out.push({
              category,
              account: cleanAccountName(item.title || sub?.value),
              timestamp: parseTimestampMs(sub?.timestamp)
            });
          }
        } else {
          const ts = parseTimestampMs(item.timestamp ?? item.creation_timestamp);
          out.push({
            category,
            account: cleanAccountName(item.title),
            timestamp: ts
          });
        }
      }
    };

    if (Array.isArray(json)) {
      extractFromArray(json);
    } else if (json && typeof json === 'object') {
      for (const value of Object.values(json)) {
        if (Array.isArray(value)) extractFromArray(value);
      }
    }
    return out;
  }

  /**
   * Normalizes a ZIP path for reliable matching across OS separators and nested wrapper folders.
   */
  function normalizePath(path) {
    return (path || '').replace(/\\/g, '/').toLowerCase();
  }

  /**
   * Classifies a JSON file path inside the ZIP archive.
   */
  function classifyJsonFile(rawPath) {
    const p = normalizePath(rawPath);
    const fileName = p.split('/').pop() || '';

    // Skip macOS metadata / hidden files
    if (p.includes('__macosx/') || fileName.startsWith('._')) return null;

    // Messages (inbox / message requests)
    if (/(^|\/)messages\/(inbox|e2ee_cutover|message_requests)\/[^/]+\/message_\d+\.json$/.test(p)) {
      return 'message';
    }
    if (/(^|\/)messages\/.*\/message(_\d+)?\.json$/.test(p)) {
      return 'message';
    }

    // Followers & Following
    if (/followers_\d+\.json$/.test(fileName) || fileName === 'followers.json') return 'followers';
    if (fileName === 'following.json' || /following_\d+\.json$/.test(fileName)) return 'following';
    if (/recently_unfollowed/.test(fileName)) return 'unfollowed';

    // Likes
    if (fileName === 'liked_posts.json' || fileName === 'likes.json') return 'liked_posts';
    if (fileName === 'liked_comments.json') return 'liked_comments';

    // Comments
    if (/^post_comments(_\d+)?\.json$/.test(fileName) || /^reels_comments(_\d+)?\.json$/.test(fileName) || fileName === 'comments.json') {
      return 'comments';
    }
    if (/(^|\/)comments\//.test(p) && !/settings|hype|restricted/.test(fileName)) {
      return 'comments';
    }

    // Media: Posts, Reels, Stories
    if (/^stories(_\d+)?\.json$/.test(fileName) || fileName === 'archived_stories.json') return 'stories';
    if (/^reels(_\d+)?\.json$/.test(fileName)) return 'reels';
    if (/^posts(_\d+)?\.json$/.test(fileName) || /^archived_posts(_\d+)?\.json$/.test(fileName) || fileName === 'media.json') {
      return 'posts';
    }

    // Story Interactions
    if (/(^|\/)story_sticker_interactions\//.test(p) || /(^|\/)story_interactions\//.test(p)) {
      if (/story_likes/.test(fileName)) return 'story_likes';
      if (/polls/.test(fileName)) return 'story_polls';
      if (/quiz/.test(fileName)) return 'story_quizzes';
      if (/emoji_sliders/.test(fileName)) return 'story_sliders';
      if (/questions/.test(fileName)) return 'story_questions';
      return 'story_other';
    }
    if (fileName === 'story_likes.json') return 'story_likes';

    // Saved posts
    if (fileName === 'saved_posts.json') return 'saved_posts';

    return null;
  }

  /**
   * Attempts to load up to MAX_MEDIA_PREVIEWS local thumbnail images from the ZIP
   * corresponding to 2026 posts. Uses temporary Object URLs tracked by fileHandler.
   */
  async function extractMediaPreviews(zip, posts, targetYear) {
    const urls = [];
    const fileHandler = window.InstaWrapped.fileHandler;
    if (!zip || !Array.isArray(posts) || posts.length === 0) return urls;

    // Build lookup of zip image entries normalized by lowercase suffix
    const imageMap = new Map();
    zip.forEach((relPath, entry) => {
      if (entry.dir) return;
      const norm = normalizePath(relPath);
      if (/\.(jpe?g|png|webp)$/.test(norm) && !norm.includes('__macosx')) {
        imageMap.set(norm, entry);
      }
    });

    if (imageMap.size === 0) return urls;

    const yearPostsWithUri = posts
      .filter((p) => p.uri && p.timestamp && new Date(p.timestamp).getFullYear() === targetYear)
      .sort((a, b) => b.timestamp - a.timestamp);

    const seen = new Set();
    for (const post of yearPostsWithUri) {
      if (urls.length >= MAX_MEDIA_PREVIEWS) break;
      const targetNorm = normalizePath(post.uri);
      if (seen.has(targetNorm) || !/\.(jpe?g|png|webp)$/.test(targetNorm)) continue;

      let entry = imageMap.get(targetNorm);
      if (!entry) {
        // Fallback: match by suffix (some exports wrap inside a top-level folder)
        for (const [key, candidate] of imageMap.entries()) {
          if (key.endsWith('/' + targetNorm) || key.endsWith(targetNorm)) {
            entry = candidate;
            break;
          }
        }
      }

      if (entry) {
        seen.add(targetNorm);
        try {
          const blob = await entry.async('blob');
          // Keep preview blobs reasonable (skip > 6 MB images)
          if (blob.size > 0 && blob.size <= 6 * 1024 * 1024) {
            const mime = targetNorm.endsWith('.png')
              ? 'image/png'
              : targetNorm.endsWith('.webp')
                ? 'image/webp'
                : 'image/jpeg';
            const typedBlob = blob.type ? blob : new Blob([blob], { type: mime });
            const url = URL.createObjectURL(typedBlob);
            fileHandler.registerObjectUrl(url);
            urls.push(url);
          }
        } catch {
          // Ignore individual unreadable image
        }
      }
    }

    return urls;
  }

  /**
   * Main entry point: extracts and normalizes an Instagram JSZip archive.
   */
  async function parseInstagramZip(zip, options = {}) {
    const targetYear = options.year || 2026;
    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};

    const allJsonEntries = [];
    let htmlOnlyHintCount = 0;

    zip.forEach((relPath, entry) => {
      if (entry.dir) return;
      const norm = normalizePath(relPath);
      if (norm.includes('__macosx/')) return;
      if (norm.endsWith('.json')) {
        allJsonEntries.push({ path: relPath, entry });
      } else if (norm.endsWith('.html')) {
        htmlOnlyHintCount += 1;
      }
    });

    if (allJsonEntries.length === 0) {
      if (htmlOnlyHintCount > 0) {
        throw new Error('HTML_EXPORT_NOT_SUPPORTED');
      }
      throw new Error('NO_JSON_FILES');
    }

    const relevant = [];
    for (const item of allJsonEntries) {
      const category = classifyJsonFile(item.path);
      if (category) {
        relevant.push({ ...item, category });
      }
    }

    if (relevant.length === 0) {
      throw new Error('UNRECOGNIZED_EXPORT');
    }

    // Normalized output buckets
    const parsed = {
      targetYear,
      followers: [],
      following: [],
      unfollowed: [],
      posts: [],
      reels: [],
      stories: [],
      comments: [],
      likedPosts: [],
      likedComments: [],
      storyInteractions: [],
      savedPosts: [],
      messageThreads: [],
      mediaPreviewUrls: [],
      sources: {
        followers: false,
        following: false,
        unfollowed: false,
        posts: false,
        reels: false,
        stories: false,
        comments: false,
        likedPosts: false,
        likedComments: false,
        storyInteractions: false,
        savedPosts: false,
        messages: false
      },
      meta: {
        totalJsonFiles: allJsonEntries.length,
        matchedFiles: relevant.length,
        warnings: []
      }
    };

    const total = relevant.length;
    for (let i = 0; i < total; i++) {
      const { path, entry, category } = relevant[i];
      const progressPct = 22 + Math.round(((i + 1) / total) * 58);

      if (i % 4 === 0 || i === total - 1) {
        let stageMsg = 'Finding your Instagram story...';
        if (category === 'liked_posts' || category === 'comments' || category === 'message') {
          stageMsg = 'Counting your interactions...';
        } else if (category === 'posts' || category === 'stories' || category === 'reels') {
          stageMsg = 'Discovering your most active days...';
        }
        onProgress({
          percent: progressPct,
          message: stageMsg,
          detail: `Analyzed ${i + 1} of ${total} relevant data files`,
          stage: 'Parsing JSON locally'
        });
        await yieldToBrowser();
      }

      let rawText;
      try {
        rawText = await entry.async('text');
      } catch {
        parsed.meta.warnings.push(`Skipped unreadable file: ${path.split('/').pop()}`);
        continue;
      }

      const { ok, value } = safeJsonParse(rawText);
      rawText = null;
      if (!ok || value === null) {
        parsed.meta.warnings.push(`Skipped malformed JSON: ${path.split('/').pop()}`);
        continue;
      }

      try {
        switch (category) {
          case 'followers': {
            const arr = Array.isArray(value) ? value : (value.relationships_followers || []);
            const entries = extractStringListEntries(arr);
            if (entries.length > 0 || Array.isArray(arr)) {
              parsed.sources.followers = true;
              parsed.followers.push(...entries);
            }
            break;
          }
          case 'following': {
            const arr = Array.isArray(value) ? value : (value.relationships_following || []);
            const entries = extractStringListEntries(arr);
            if (entries.length > 0 || Array.isArray(arr)) {
              parsed.sources.following = true;
              parsed.following.push(...entries);
            }
            break;
          }
          case 'unfollowed': {
            const arr = Array.isArray(value)
              ? value
              : (value.relationships_unfollowed_users || value.relationships_recently_unfollowed_accounts || []);
            const entries = extractStringListEntries(arr);
            parsed.sources.unfollowed = true;
            parsed.unfollowed.push(...entries);
            break;
          }
          case 'liked_posts': {
            const arr = Array.isArray(value) ? value : (value.likes_media_likes || value.media_likes || []);
            const entries = extractStringListEntries(arr);
            parsed.sources.likedPosts = true;
            parsed.likedPosts.push(...entries);
            break;
          }
          case 'liked_comments': {
            const arr = Array.isArray(value) ? value : (value.likes_comment_likes || []);
            const entries = extractStringListEntries(arr);
            parsed.sources.likedComments = true;
            parsed.likedComments.push(...entries);
            break;
          }
          case 'comments': {
            const entries = extractComments(value);
            parsed.sources.comments = true;
            parsed.comments.push(...entries);
            break;
          }
          case 'posts': {
            const items = extractMediaItems(value, 'post');
            parsed.sources.posts = true;
            for (const item of items) {
              if (item.type === 'story') {
                parsed.sources.stories = true;
                parsed.stories.push(item);
              } else if (item.type === 'reel') {
                parsed.sources.reels = true;
                parsed.reels.push(item);
              } else {
                parsed.posts.push(item);
              }
            }
            break;
          }
          case 'reels': {
            const items = extractMediaItems(value, 'reel');
            parsed.sources.reels = true;
            parsed.reels.push(...items);
            break;
          }
          case 'stories': {
            const items = extractMediaItems(value, 'story');
            parsed.sources.stories = true;
            parsed.stories.push(...items);
            break;
          }
          case 'story_likes':
          case 'story_polls':
          case 'story_quizzes':
          case 'story_sliders':
          case 'story_questions':
          case 'story_other': {
            const items = extractStoryInteractions(value, category);
            parsed.sources.storyInteractions = true;
            parsed.storyInteractions.push(...items);
            break;
          }
          case 'saved_posts': {
            const arr = Array.isArray(value) ? value : (value.saved_saved_media || []);
            const entries = extractStringListEntries(arr);
            parsed.sources.savedPosts = true;
            parsed.savedPosts.push(...entries);
            break;
          }
          case 'message': {
            const meta = extractMessageMetadata(value);
            if (meta && meta.events.length > 0) {
              parsed.sources.messages = true;
              parsed.messageThreads.push(meta);
            }
            break;
          }
          default:
            break;
        }
      } catch {
        parsed.meta.warnings.push(`Unexpected structure in: ${path.split('/').pop()}`);
      }
    }

    // Deduplicate followers/following accounts where exports split files
    parsed.followers = dedupeByAccount(parsed.followers);
    parsed.following = dedupeByAccount(parsed.following);

    onProgress({
      percent: 84,
      message: 'Putting your 2026 together...',
      detail: 'Checking for local media thumbnails',
      stage: 'Finalizing recap'
    });

    if (parsed.posts.length > 0) {
      parsed.mediaPreviewUrls = await extractMediaPreviews(zip, parsed.posts, targetYear);
    }

    // Verify we have at least some real Instagram data
    const hasAnyData =
      parsed.followers.length > 0 ||
      parsed.following.length > 0 ||
      parsed.unfollowed.length > 0 ||
      parsed.posts.length > 0 ||
      parsed.reels.length > 0 ||
      parsed.stories.length > 0 ||
      parsed.comments.length > 0 ||
      parsed.likedPosts.length > 0 ||
      parsed.likedComments.length > 0 ||
      parsed.storyInteractions.length > 0 ||
      parsed.savedPosts.length > 0 ||
      parsed.messageThreads.length > 0;

    if (!hasAnyData) {
      throw new Error('EMPTY_EXPORT_DATA');
    }

    return parsed;
  }

  function dedupeByAccount(items) {
    const map = new Map();
    const untitled = [];
    for (const item of items) {
      if (!item.account) {
        untitled.push(item);
        continue;
      }
      const key = item.account.toLowerCase();
      if (!map.has(key)) {
        map.set(key, item);
      } else {
        const existing = map.get(key);
        if (!existing.timestamp && item.timestamp) {
          map.set(key, item);
        }
      }
    }
    return [...map.values(), ...untitled];
  }

  return {
    parseInstagramZip,
    parseTimestampMs,
    fixInstagramEncoding
  };
})();
