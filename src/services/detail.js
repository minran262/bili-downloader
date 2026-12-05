// 视频详情：稿件信息 / 分P / 相关推荐 / 评论
import { getClient } from './session.js';
import { normalizeImageUrl } from './imgurl.js';

export async function fetchDetail(bvid) {
  const c = getClient();
  const r = await c.request('/x/web-interface/view', { bvid: bvid }, {});
  if (!r.ok) return { ok: false, message: r.message || '稿件信息获取失败' };
  const d = r.data || {};
  const cid = Number(d.cid) || 0;
  if (!(cid > 0)) return { ok: false, message: '稿件缺少 cid' };
  const owner = d.owner || {};
  const stat = d.stat || {};
  const pages = (d.pages || []).map(function (p) {
    return {
      cid: Number(p.cid) || 0,
      page: Number(p.page) || 1,
      title: String(p.part || 'P' + p.page),
      duration: Number(p.duration) || 0
    };
  });
  return {
    ok: true,
    bvid: String(d.bvid || bvid),
    aid: Number(d.aid) || 0,
    cid: cid,
    title: String(d.title || ''),
    desc: String(d.desc || ''),
    cover: normalizeImageUrl(d.pic || ''),
    duration: Number(d.duration) || 0,
    pubdate: Number(d.pubdate) || 0,
    owner: {
      mid: String(owner.mid || ''),
      name: String(owner.name || ''),
      face: normalizeImageUrl(owner.face || '')
    },
    stat: {
      view: Number(stat.view) || 0,
      danmaku: Number(stat.danmaku) || 0,
      reply: Number(stat.reply) || 0,
      like: Number(stat.like) || 0,
      coin: Number(stat.coin) || 0,
      fav: Number(stat.favorite) || 0,
      share: Number(stat.share) || 0
    },
    pages: pages.length ? pages : [{ cid: cid, page: 1, title: String(d.title || ''), duration: Number(d.duration) || 0 }]
  };
}

export async function fetchRelated(bvid) {
  const c = getClient();
  const r = await c.request('/x/web-interface/archive/related', { bvid: bvid }, {});
  if (!r.ok) return { ok: false, items: [], message: r.message || '' };
  const arr = Array.isArray(r.data) ? r.data : (r.data && r.data.list) || [];
  const items = [];
  arr.forEach(function (v) {
    if (!v || !v.bvid) return;
    const owner = v.owner || {};
    items.push({
      kind: 'video',
      key: 'v:' + v.bvid,
      bvid: v.bvid,
      cid: Number(v.cid) || 0,
      title: String(v.title || '未命名'),
      cover: normalizeImageUrl(v.pic || ''),
      up: String(owner.name || ''),
      upMid: String(owner.mid || ''),
      durationSec: Number(v.duration) || 0,
      view: Number((v.stat && v.stat.view) || 0),
      desc: String(v.desc || ''),
      source: 'related'
    });
  });
  return { ok: true, items: items.slice(0, 20) };
}

// 评论（前 N 条热门）
export async function fetchReplies(aid, pn, ps) {
  const c = getClient();
  const n = Math.max(1, Math.min(20, Number(ps) || 20));
  const page = Math.max(1, Number(pn) || 1);
  const r = await c.request('/x/v2/reply', { type: 1, oid: Number(aid) || 0, ps: n, sort: 2, pn: page }, {});
  if (!r.ok) return { ok: false, count: 0, items: [], page: page, message: r.message || '' };
  const dd = r.data || {};
  const arr = dd.replies || [];
  const items = arr.map(function (x) {
    const m = x.member || {};
    const content = x.content || {};
    const pics = (content.pictures || []).map(function (p) {
      return normalizeImageUrl(p.img_src || p.url || '');
    }).filter(function (u) { return !!u; });
    return {
      name: String(m.uname || ''),
      face: normalizeImageUrl(m.avatar || ''),
      text: String(content.message || '').replace(/\n+/g, ' '),
      like: Number(x.like) || 0,
      rpcount: Number(x.rcount) || 0,
      pics: pics
    };
  });
  const count = Number((dd.page && dd.page.count) || dd.count) || items.length;
  return { ok: true, count: count, items: items, page: page };
}
