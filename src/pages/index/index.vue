<template>
  <div class="app">
    <div v-if="nativeFail" class="nativeFail">
      <text class="nfTitle">当前固件缺少 fs / penio 模块</text>
      <text class="nfBody">本应用要靠其中之一读写文件、执行命令（下载合并都依赖它）。</text>
      <text class="nfBody">请升级固件，或把问题反馈给作者。</text>
    </div>
    <div v-if="mode !== 'detail'" class="nav">
      <div class="navBtn" :class="mode === 'browse' ? 'navBtnOn' : 'navBtnOff'" @click="goBrowse">
        <image class="navIco" :src="ic.video" :width="N.ico" :height="N.ico"></image>
      </div>
      <div class="navBtn" :class="mode === 'search' ? 'navBtnOn' : 'navBtnOff'" @click="goSearch">
        <image class="navIco" :src="ic.search" :width="N.ico" :height="N.ico"></image>
      </div>
      <div class="navBtn" :class="mode === 'settings' ? 'navBtnOn' : 'navBtnOff'" @click="goSettings">
        <image class="navIco" :src="ic.gear" :width="N.ico" :height="N.ico"></image>
      </div>
    </div>

    <div class="main" :class="mode === 'detail' ? 'mainFull' : ''">
      <div v-if="mode === 'browse'" class="top">
        <image class="wordmark" :src="ic.wordmark" :width="N.wm" :height="N.wmh"></image>
        <text class="brand">下载</text>
        <div class="tab" @click="setTab('rcmd')">
          <text class="tabTxt" :class="tab === 'rcmd' ? 'tabTxtOn' : ''">推荐</text>
          <div class="tabLine" :class="tab === 'rcmd' ? 'tabLineOn' : 'tabLineOff'"></div>
        </div>
        <div class="tab" @click="setTab('hot')">
          <text class="tabTxt" :class="tab === 'hot' ? 'tabTxtOn' : ''">热搜</text>
          <div class="tabLine" :class="tab === 'hot' ? 'tabLineOn' : 'tabLineOff'"></div>
        </div>
        <div class="grow"></div>
        <div class="ibtn" @click="refreshList">
          <image class="ibtnIco" :src="ic.refresh" :width="N.ico" :height="N.ico"></image>
        </div>
        <div class="ibtn" @click="goMine">
          <image v-if="!me.face" class="ibtnIco" :src="ic.user" :width="N.ico" :height="N.ico"></image>
          <image v-if="me.face" class="avatar" :src="me.face" :width="N.av" :height="N.av"></image>
        </div>
      </div>

      <div v-if="mode === 'search'" class="top">
        <div class="sbox" @click="openSearchInput">
          <text class="sboxTxt">{{ keyword ? keyword : '搜索视频、UP 主' }}</text>
        </div>
        <div class="sbtn" @click="doSearch"><text class="sbtnTxt">搜索</text></div>
        <div class="sbtn2" @click="clearSearch"><text class="sbtn2Txt">清空</text></div>
        <div class="grow"></div>
        <div class="chip" :class="stype === 'video' ? 'chipOn' : ''" @click="setStype('video')"><text class="chipTxt" :class="stype === 'video' ? 'chipTxtOn' : ''">视频</text></div>
        <div class="chip" :class="stype === 'author' ? 'chipOn' : ''" @click="setStype('author')"><text class="chipTxt" :class="stype === 'author' ? 'chipTxtOn' : ''">作者</text></div>
      </div>

      <div v-if="mode === 'author'" class="top">
        <div class="ibtn" @click="closeAuthor"><image class="ibtnIco" :src="ic.back" :width="N.ico" :height="N.ico"></image></div>
        <text class="aname">{{ author.name }}</text>
        <text class="astat">{{ author.fansText }}</text>
        <div class="grow"></div>
        <text class="astat2">{{ author.videosText }}</text>
      </div>

      <div v-if="mode === 'mine'" class="top">
        <div class="ibtn" @click="closeMine"><image class="ibtnIco" :src="ic.back" :width="N.ico" :height="N.ico"></image></div>
        <text class="aname">{{ mine.name || '我的' }}</text>
        <div class="chip" :class="mtab === 'uploads' ? 'chipOn' : ''" @click="setMtab('uploads')"><text class="chipTxt" :class="mtab === 'uploads' ? 'chipTxtOn' : ''">投稿</text></div>
        <div class="chip" :class="mtab === 'favs' ? 'chipOn' : ''" @click="setMtab('favs')"><text class="chipTxt" :class="mtab === 'favs' ? 'chipTxtOn' : ''">收藏</text></div>
        <div class="chip" :class="mtab === 'downs' ? 'chipOn' : ''" @click="setMtab('downs')"><text class="chipTxt" :class="mtab === 'downs' ? 'chipTxtOn' : ''">下载</text></div>
        <div class="grow"></div>
        <text v-if="offline" class="offtag">离线缓存</text>
        <text class="astat2">{{ msg2 }}</text>
      </div>

      <div v-if="mode === 'settings'" class="top">
        <text class="aname">设置</text>
        <div class="grow"></div>
        <text class="astat2">{{ loginText }}</text>
      </div>

      <div class="body" :class="mode === 'detail' ? 'bodyFull' : ''">

        <div v-if="mode === 'search' && !searched" class="histWrap" :style="{ opacity: an.view, transform: 'translateY(' + ty.view + 'px)' }">
          <div v-if="searchBusy" class="srchBusy">
            <div class="ldDots">
              <div v-for="d in dots" :key="d" class="ldDot" :style="dotStyle(d)"></div>
            </div>
            <text class="srchBusyTxt">{{ searchTip }}</text>
            <div class="ldTrack"><div class="ldFill" :style="{ width: searchBar + '%' }"></div></div>
            <text class="srchBusySub">正在连接 B 站，请稍候…</text>
          </div>
          <div v-else class="srchIdle">
            <text v-if="emptyText" class="srchErr">{{ emptyText }}</text>
          <div class="histHead">
            <text class="histLabel">搜索历史</text>
            <div class="grow"></div>
            <div v-if="hist.length" class="histClear" @click="clearHist"><text class="histClearTxt">清空</text></div>
          </div>
          <div v-for="(h, hi) in hist" :key="h" class="histRow" :style="cardStyle(hi)" @click="quickSearch(h)">
            <text class="histTxt">{{ h }}</text>
          </div>
          <text v-if="!hist.length" class="emptyTxt">点上面搜索框，输入关键词开始搜索</text>
          </div>
        </div>

        <div v-if="mode === 'search' && searched && searchBusy" class="srchBadge">
          <div class="ldDots">
            <div v-for="d in dots" :key="d" class="ldDot" :style="dotStyle(d)"></div>
          </div>
          <text class="srchBadgeTxt">{{ searchTip || '正在搜索…' }}</text>
          <div class="srchBadgeBar"><div class="srchBadgeFill" :style="{ width: searchBar + '%' }"></div></div>
        </div>

        <div class="rows" :class="mode === 'settings' ? 'rowsOff' : ''" :style="{ opacity: an.view * ((mode === 'search' && searchBusy && searched) ? 0.45 : 1), transform: 'translateY(' + ty.view + 'px)' }">
          <!-- 首页：推荐（独立面板，保留自己的滚动位置） -->
          <div class="hwrap hwAbs" :class="(mode === 'browse' && tab === 'rcmd') ? 'hwOn' : 'hwOff'">
            <scroller class="hrow" scroll-direction="horizontal" show-scrollbar="false">
              <div class="hinner">
                <div v-for="(it, i) in list" :key="it.key" class="vcard" :style="cardStyle(i)" @click="openItem(it)">
                  <image class="vcover" :src="it.cover" :width="N.cw" :height="N.ch"></image>
                  <text class="vtitle">{{ it.title }}</text>
                  <text class="vmeta">{{ it.meta }}</text>
                </div>
                <div v-if="list.length > 0" class="morecard" @click="loadMore">
                  <div class="moreCircle"><text class="morePlus">+</text></div>
                  <text class="moreTxt">{{ moreBusy ? '加载中' : '刷新更多' }}</text>
                </div>
                <text v-if="list.length === 0" class="emptyTxt">{{ feedEmptyText }}</text>
              </div>
            </scroller>
          </div>

          <!-- 首页：热搜（独立面板） -->
          <div class="hwrap hwAbs" :class="(mode === 'browse' && tab === 'hot') ? 'hwOn' : 'hwOff'">
            <scroller class="hrow" scroll-direction="horizontal" show-scrollbar="false">
              <div class="hinner">
                <div v-for="(it, i) in hotList" :key="it.key" class="vcard" :style="cardStyle(i)" @click="openItem(it)">
                  <image class="vcover" :src="it.cover" :width="N.cw" :height="N.ch"></image>
                  <text class="vtitle">{{ it.title }}</text>
                  <text class="vmeta">{{ it.meta }}</text>
                </div>
                <div v-if="hotList.length > 0" class="morecard" @click="hotMore">
                  <div class="moreCircle"><text class="morePlus">+</text></div>
                  <text class="moreTxt">{{ hotBusy ? '加载中' : '换一批' }}</text>
                </div>
                <text v-if="hotList.length === 0" class="emptyTxt">{{ hotEmptyText }}</text>
              </div>
            </scroller>
          </div>

          <!-- 搜索结果 -->
          <div class="hwrap hwAbs" :class="(mode === 'search' && searched) ? 'hwOn' : 'hwOff'">
            <scroller class="hrow" scroll-direction="horizontal" show-scrollbar="false">
              <div class="hinner">
                <div v-for="(it, i) in searchList" :key="it.key" class="vcard" :class="it.kind === 'author' ? 'vcardAuthor' : ''" :style="cardStyle(i)" @click="openItem(it)">
                  <image v-if="it.kind === 'author'" class="acover" :src="it.face || it.cover" :width="N.acw" :height="N.acw"></image>
                  <image v-else class="vcover" :src="it.cover" :width="N.cw" :height="N.ch"></image>
                  <text class="vtitle" :class="it.kind === 'author' ? 'vtCenter' : ''">{{ it.title }}</text>
                  <text class="vmeta" :class="it.kind === 'author' ? 'vtCenter' : ''">{{ it.meta }}</text>
                </div>
                <div v-if="searchList.length > 0" class="morecard" @click="searchMore">
                  <div class="moreCircle"><text class="morePlus">+</text></div>
                  <text class="moreTxt">{{ moreBusy ? '加载中' : '加载更多' }}</text>
                </div>
                <text v-if="searchList.length === 0 && searched" class="emptyTxt">{{ emptyText }}</text>
              </div>
            </scroller>
          </div>

          <!-- 作者页 -->
          <div class="hwrap hwAbs" :class="mode === 'author' ? 'hwOn' : 'hwOff'">
            <scroller class="hrow" scroll-direction="horizontal" show-scrollbar="false">
              <div class="hinner">
                <div class="acard" @click="openAuthor(author.mid, author.name, author.face)">
                  <image class="acover" :src="author.face" :width="N.acw" :height="N.acw"></image>
                  <text class="vtitle">{{ author.name }}</text>
                  <text class="vmeta">{{ author.fansText }}</text>
                </div>
                <div v-for="(it, i) in authorItems" :key="it.key" class="vcard" :style="cardStyle(i + 1)" @click="openItem(it)">
                  <image class="vcover" :src="it.cover" :width="N.cw" :height="N.ch"></image>
                  <text class="vtitle">{{ it.title }}</text>
                  <text class="vmeta">{{ it.meta }}</text>
                </div>
                <div v-if="authorItems.length > 0" class="morecard" @click="authorMore">
                  <div class="moreCircle"><text class="morePlus">+</text></div>
                  <text class="moreTxt">{{ moreBusy ? '加载中' : '加载更多' }}</text>
                </div>
              </div>
            </scroller>
          </div>

          <!-- 个人主页 -->
          <div class="hwrap hwAbs" :class="mode === 'mine' ? 'hwOn' : 'hwOff'">
            <scroller class="hrow" scroll-direction="horizontal" show-scrollbar="false">
              <div class="hinner">
                <div v-for="(it, i) in mineItems" :key="it.key" class="vcard" :style="cardStyle(i)" @click="openItem(it)">
                  <image class="vcover" :src="it.cover" :width="N.cw" :height="N.ch"></image>
                  <text class="vtitle">{{ it.title }}</text>
                  <text class="vmeta">{{ it.meta }}</text>
                </div>
                <text v-if="mineItems.length === 0" class="emptyTxt">{{ emptyText }}</text>
              </div>
            </scroller>
          </div>
        </div>

        <div v-if="mode === 'settings'" class="swrap">
          <scroller class="sscroll" show-scrollbar="false">
<div class="scolFull" :style="{ opacity: an.settings, transform: 'translateY(' + ty.settings + 'px)' }">
<div class="scard" :style="cardStyle(0)">
<text class="scardT">下载</text>
<div class="srow"><text class="slabel">清晰度</text><div class="schips"><div class="chip2" :class="qn === 80 ? 'chip2On' : ''" @click="setQn(80)"><text class="chip2Txt" :class="qn === 80 ? 'chip2TxtOn' : ''">1080P</text></div><div class="chip2" :class="qn === 64 ? 'chip2On' : ''" @click="setQn(64)"><text class="chip2Txt" :class="qn === 64 ? 'chip2TxtOn' : ''">720P</text></div><div class="chip2" :class="qn === 32 ? 'chip2On' : ''" @click="setQn(32)"><text class="chip2Txt" :class="qn === 32 ? 'chip2TxtOn' : ''">480P</text></div></div></div>
<div class="srow"><text class="slabel">保存到</text><text class="sval">LoliMedia / 应用文件夹</text></div>
</div>
<div class="scard" :style="cardStyle(1)">
<text class="scardT">推荐</text>
<div class="srow"><text class="slabel">推荐源</text><div class="schips"><div class="chip2" :class="recSrc === 'web' ? 'chip2On' : ''" @click="setRecSrc('web')"><text class="chip2Txt" :class="recSrc === 'web' ? 'chip2TxtOn' : ''">网页版</text></div><div class="chip2" :class="recSrc === 'mobile' ? 'chip2On' : ''" @click="setRecSrc('mobile')"><text class="chip2Txt" :class="recSrc === 'mobile' ? 'chip2TxtOn' : ''">手机版</text></div></div></div>
<div class="srow"><text class="slabel">按账号推荐</text><div class="schips"><div class="chip2" :class="!recAnon ? 'chip2On' : ''" @click="toggleRecAnon"><text class="chip2Txt" :class="!recAnon ? 'chip2TxtOn' : ''">{{ recAnon ? '关' : '开' }}</text></div></div></div>
</div>
<div class="scard" :style="cardStyle(2)">
<text class="scardT">LoliMedia</text>
<div class="srow"><text class="slabel">列表不刷新</text><div class="schips"><div class="sbtn3" @click="doReloadLoli"><text class="sbtn3Txt">重启刷新</text></div></div></div>
<text class="shint">共用一个后台进程，重启宿主后 5 秒自动打开</text>
</div>
<div class="scard" :style="cardStyle(3)">
<text class="scardT">账号</text>
<div class="srow"><text class="slabel">状态</text><text class="sval">{{ loggedIn ? (me.name || '已登录') : '未登录（仅可浏览 480P）' }}</text></div>
<div class="srow"><div v-if="!loggedIn" class="sbtn3" @click="openQr"><text class="sbtn3Txt">扫码登录</text></div><div v-if="loggedIn" class="sbtn3" @click="doLogout"><text class="sbtn3Txt">退出登录</text></div><div class="sbtn3" @click="reloadLogin"><text class="sbtn3Txt">刷新状态</text></div><div class="grow"></div><text class="sval2">v1.1.1</text></div>
</div>
<div class="scard" :style="cardStyle(4)">
<text class="scardT">诊断</text>
<div class="srow"><div class="sbtn3" @click="openLog"><text class="sbtn3Txt">查看运行日志</text></div><div class="sbtn3" @click="doCleanJunk"><text class="sbtn3Txt">清中间文件</text></div><div class="grow"></div></div>
</div>
            </div>
          </scroller>
        </div>

        <div v-if="mode === 'detail'" class="detail dabs" :style="{ opacity: an.detail, transform: 'translateY(' + ty.detail + 'px)' }" @click="noopTap">
          <div class="dleft">
            <image class="dcover" resize="cover" :style="{ opacity: 0.55 }" :src="detail.cover" :width="N.dcw" :height="N.dch"></image>
            <div class="dctr">
              <div v-if="!dlDone" class="dbtnMain" @click="startDl('loli')"><text class="dbtnMainTxt">下载到 LoliMedia</text></div>
              <div v-if="!dlDone" class="dbtnSub" @click="startDl('app')"><text class="dbtnSubTxt">下载到应用文件夹</text></div>
              <div v-if="dlDone && dl && dl.target === 'loli'" class="dbtnMain" @click="openLoli"><text class="dbtnMainTxt">打开 LoliMedia</text></div>
              <div v-if="dlDone && (!dl || dl.target !== 'loli')" class="dbtnMain" @click="startDl('loli')"><text class="dbtnMainTxt">下载到 LoliMedia</text></div>
              <div v-if="dlDone && (!dl || dl.target !== 'loli')" class="dbtnSub" @click="openLoliDir"><text class="dbtnSubTxt">查看下载位置</text></div>
              <div v-if="dlDone && dl && dl.target === 'loli'" class="dbtnReload" @click="doReloadLoli"><text class="dbtnReloadTxt">重启词典笔刷新列表</text></div>
              <text v-if="dlDone && dl && dl.target === 'loli'" class="dbtnTip">重启后 5 秒自动打开 LoliMedia</text>
              <text v-if="dlDone && (!dl || dl.target !== 'loli')" class="dbtnTip">已保存到应用文件夹，可在「个人主页 - 下载」里离线观看</text>
              <div v-if="dl && dl.phase !== 'done'" class="dprog">
                <div class="dprogTrack">
                  <div class="dprogFill" :style="dlFillStyle"></div>
                  <div v-if="dl.phase === 'download'" class="dprogShine" :style="dlShineStyle"></div>
                </div>
                <div class="dprogMeta">
                  <text class="dprogTxt">{{ dlPhaseText }}</text>
                  <text v-if="dlSizeText" class="dprogNum">{{ dlSizeText }}</text>
                </div>
                <text v-if="dlSpeedText" class="dprogSpeed">{{ dlSpeedText }}</text>
              </div>
            </div>
          </div>

          <div class="dright">
            <div class="dhead">
              <image class="dface" :src="detail.ownerFace" :width="N.fz" :height="N.fz" @click="openAuthor(detail.ownerMid, detail.ownerName, detail.ownerFace)"></image>
              <div class="dheadTxt">
                <text class="dname">{{ detail.ownerName || '未知 UP 主' }}</text>
                <text class="dmeta">{{ detail.subText }}</text>
              </div>
              <div class="grow"></div>
              <div class="dcmtBtn" @click="openCmt"><text class="dcmtBtnTxt">评论 {{ detail.replyText }}</text></div>
              <div class="dback" @click="closeDetail"><image class="dbackIco" :src="ic.back" :width="N.ico" :height="N.ico"></image></div>
            </div>

            <text class="dtitle">{{ detail.title }}</text>

            <scroller class="dbody" direction="vertical">
              <div class="dbodyInner">
                <text class="seclabel">简介</text>
                <text class="ddesc">{{ detail.desc || '（无简介）' }}</text>

                <div v-if="detail.pages.length > 1">
                  <text class="seclabel">分P · {{ detail.pages.length }}</text>
                  <div v-for="p in detail.pages" :key="p.cid" class="pitem" @click="selectPage(p)">
                    <text class="pitemTxt" :class="p.cid === curCid ? 'pitemOn' : ''">{{ p.label }}</text>
                  </div>
                  <div class="pallRow">
                    <div class="pallBtn" @click="startDlAll('loli')"><text class="pallTxt">全部 → LoliMedia</text></div>
                    <div class="pallBtn" @click="startDlAll('app')"><text class="pallTxt">全部 → 应用文件夹</text></div>
                  </div>
                </div>

                <text class="seclabel">相关推荐</text>
                <div v-for="it in related" :key="it.key" class="relitem" @click="openItem(it)">
                  <image class="relcover" resize="cover" :src="it.cover" :width="N.rcw" :height="N.rch"></image>
                  <div class="relbody">
                    <text class="reltitle">{{ it.title }}</text>
                    <text class="relup">{{ it.up || 'UP 主' }}</text>
                  </div>
                </div>

              </div>
            </scroller>
          </div>

          <div v-if="cmtOpen" class="cmtWrap" :style="{ opacity: an.cmt, transform: 'translateY(' + ty.cmt + 'px)' }" @click="noopTap">
            <div class="cmtHead">
              <text class="cmtHeadTxt">评论 · {{ detail.replyText }}</text>
              <div class="grow"></div>
              <div class="dback" @click="closeCmt"><image class="dbackIco" :src="ic.back" :width="N.ico" :height="N.ico"></image></div>
            </div>
            <scroller class="cmtBody" show-scrollbar="false">
              <div class="cmtBodyInner">
                <div v-for="(c, i) in cmtAll" :key="c.id || i" class="cmt" :style="cmtStyle(i)">
                  <text class="cmtName">{{ c.name }}</text>
                  <text class="cmtTxt">{{ c.text }}</text>
                  <div v-if="c.pics && c.pics.length" class="cmtPics">
                    <image v-for="(p, pi) in c.pics" :key="pi" class="cmtPic" :src="p" resize="cover" @click="zoomShow(p)"></image>
                  </div>
                </div>
                <div v-if="cmtAll.length" class="cmtMore" @click="loadCmtMore">
                  <text class="cmtMoreTxt">{{ cmtMoreBusy ? '加载中…' : '加载更多评论' }}</text>
                </div>
                <text v-if="cmtAll.length === 0" class="ddesc">{{ cmtEmpty || '暂无评论' }}</text>
              </div>
            </scroller>
          </div>
        </div>
        <div v-if="qrOpen" class="qrWrap" @click="noopTap">
          <div class="qrCard">
            <div class="qrHead">
              <text class="qrTitle">扫码登录</text>
              <div class="dback" @click="closeQr"><image class="dbackIco" :src="ic.back"></image></div>
            </div>
            <div v-if="qrSegs.length" class="qrCanvas" :style="qrCanvasStyle"><div v-for="(s, si) in qrSegs" :key="si" class="qrSeg" :style="s"></div></div>
            <text class="qrMsg">{{ qrMsg }}</text>
            <text class="qrHint">手机 B 站 App → 我的 → 扫一扫</text>
          </div>
        </div>
      <text v-if="toast" class="toast" :style="{ opacity: toastAn, transform: 'translateY(' + (16 - toastAn * 16) + 'px)' }">{{ toast }}</text>

        <div v-if="mode === 'mine' && mtab === 'favs' && favFolders.length > 0" class="favbar">
          <scroller class="favrow" scroll-direction="horizontal" show-scrollbar="false">
            <div class="favinner">
              <div v-for="f in favFolders" :key="f.id" class="chip favChip" :class="f.id === favId ? 'chipOn' : ''" @click="pickFav(f)">
                <text class="chipTxt" :class="f.id === favId ? 'chipTxtOn' : ''">{{ f.label }}</text>
              </div>
            </div>
          </scroller>
        </div>
      </div>
    </div>
    <div v-if="zoomSrc" class="zoomWrap dabs" :style="{ opacity: an.zoom }" @click="closeZoom">
      <image class="zoomImg" :src="zoomSrc" resize="contain"></image>
      <text class="zoomHint">点任意位置关闭</text>
    </div>
    <div v-if="logOpen" class="lgWrap dabs" :style="{ opacity: an.log, transform: 'translateY(' + ty.log + 'px)' }" @click="noopTap">
      <div class="lgHead">
        <text class="lgTitle">运行日志</text>
        <div class="lgBtns">
          <div class="lgBtn" @click="refreshLog"><text class="lgBtnTxt">刷新</text></div>
          <div class="lgBtn" @click="doClearLog"><text class="lgBtnTxt">清空</text></div>
          <div class="lgBtn" @click="closeLog"><text class="lgBtnTxt">关闭</text></div>
        </div>
      </div>
      <scroller class="lgScroll" show-scrollbar="false">
        <div class="lgBody">
          <text v-if="!logLines.length" class="lgEmpty">还没有日志，下载一次就会有记录</text>
          <text v-for="(l, i) in logLines" :key="i" class="lgLine">{{ l }}</text>
        </div>
      </scroller>
    </div>
    <div v-if="splash" class="sp" @click="noopTap">
      <image class="spWm" :src="ic.wordmark" :width="N.spWm" :height="N.spWmh"></image>
      <text class="spTitle">视频下载器</text>
      <text class="spTxt2">下到 LoliMedia 的视频不会立刻出现在它的列表里（它读的是缓存索引）。点「重启刷新」即可：本应用会一起关闭，5 秒后自动打开 LoliMedia。</text>
      <text class="spNote2">想避开重启，可以先下到「应用文件夹」，在本应用里直接看。</text>
      <text class="spNote">部分功能未登录时不可用：1080P 下载、个人主页、收藏夹。扫码登录在「设置」里。</text>
      <div class="spBtn" @click="finishSplash"><text class="spBtnTxt">知道了</text></div>
    </div>
  </div>
</template>

<script>
import { ensureSession, ensureMixin, getClient, sessionState, applyLogin, logout as sessionLogout } from '../../services/session.js';
import { generateQr, pollQr } from '../../services/login.js';
import { encodeQr } from '../../services/bili/qrcode.js';
import { writeQrPng } from '../../services/qrpng.js';
import { reopenLoli, LOLI_REOPEN_DELAY_S } from '../../services/loli.js';

function withTimeout(p, ms, fallback) {
  return new Promise(function (resolve) {
    let done = false;
    const t = setTimeout(function () {
      if (done) return;
      done = true;
      resolve(fallback);
    }, ms);
    Promise.resolve(p).then(function (v) {
      if (done) return;
      done = true;
      clearTimeout(t);
      resolve(v);
    }).catch(function (e) {
      if (done) return;
      done = true;
      clearTimeout(t);
      resolve({ ok: false, message: (e && e.message) || String(e) });
    });
  });
}
function fmtDur(sec) {
  const s = Number(sec) || 0;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}
import { fetchRecommended, fetchPopular, searchBili, formatCount } from '../../services/feed.js';
import { fetchAuthor, fetchAuthorVideos, fmtCount } from '../../services/space.js';
import { fetchMyInfo, fetchMyVideos, fetchFavFolders, fetchFavItems } from '../../services/mine.js';
import { getCache, setCache } from '../../services/cache.js';
import { fetchDetail, fetchRelated, fetchReplies } from '../../services/detail.js';
import { newTask, runTask, fmtBytes, getTask, existingOutput, cleanAllLegacy } from '../../services/download.js';
import { tailLines, clearLog as clearLogFile, logLine, flush as flushLog } from '../../services/log.js';
import { getLibrary } from '../../services/library.js';
import { readIndex } from '../../services/loli.js';
import { sh, readText, writeTextAtomic, mkdirp } from '../../services/shell.js';
import { probeNative } from '../../services/native.js';
import { input } from '../../services/input.js';
import { logWarn } from '../../services/storage.js';
import { normalizeImageUrl } from '../../services/imgurl.js';
import { tween, easeOutCubic, easeOutBack } from '../../services/anim.js';
import icLogo from '../../assets/bili_logo.png';
import icWordmark from '../../assets/bili_wordmark.png';
import icVideo from '../../assets/icons/ic_video.png';
import icSearch from '../../assets/icons/ic_search.png';
import icGear from '../../assets/icons/ic_gear.png';
import icRefresh from '../../assets/icons/ic_refresh.png';
import icBack from '../../assets/icons/ic_back.png';
import icUser from '../../assets/icons/ic_user.png';
import icFolder from '../../assets/icons/ic_folder.png';

const ICO = { wordmark: icWordmark, logo: icLogo, video: icVideo, search: icSearch, gear: icGear, refresh: icRefresh, back: icBack, user: icUser, folder: icFolder };

const LOLI_APPID = '8001687764241349';
const LOLI_PAGE = 'apps_bilis';
const HIST_DIR = '/userdisk/bili_downloader';
const FEED_CACHE_FILE = '/userdisk/bili_downloader/feed_cache.json';
const AUTHOR_CACHE_DIR = HIST_DIR;
const AUTHOR_CACHE_MS = 10 * 60 * 1000;
const HIST_FILE = '/userdisk/bili_downloader/hist.json';

function envNum(k, def) {
  try {
    if (typeof WXEnvironment !== 'undefined' && WXEnvironment && WXEnvironment[k] > 0) return Number(WXEnvironment[k]);
  } catch (e) {}
  return def;
}

function dateText(ts) {
  const n = Number(ts) || 0;
  if (!n) return '';
  const d = new Date(n < 1e12 ? n * 1000 : n);
  const mm = d.getMonth() + 1;
  const dd = d.getDate();
  const y = d.getFullYear();
  const nowY = new Date().getFullYear();
  const md = (mm < 10 ? '0' : '') + mm + '-' + (dd < 10 ? '0' : '') + dd;
  return y === nowY ? md : y + '-' + md;
}

function fileSrc(u) {
  const s = String(u || '');
  if (!s) return '';
  if (/^https?:/i.test(s)) return normalizeImageUrl(s);
  if (s.charAt(0) === '/') return 'file://' + s;
  return s;
}

const SPLASH_DIR = '/userdisk/bili_downloader';
const SPLASH_VER = 'v2';
const CFG_FILE = '/userdisk/bili_downloader/cfg.json';
const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const SPLASH_FILE = '/userdisk/bili_downloader/splash_seen';

function plain(it) {
  return {
    kind: it.kind || 'video',
    key: it.key || (it.kind === 'author' ? 'u:' + it.mid : 'v:' + it.bvid),
    bvid: it.bvid || '',
    cid: Number(it.cid) || 0,
    mid: it.mid || '',
    title: it.title || it.name || '未命名',
    cover: normalizeImageUrl(it.cover || it.face || ''),
    face: normalizeImageUrl(it.face || ''),
    up: it.up || it.name || '',
    upMid: it.upMid || it.mid || '',
    durationSec: Number(it.durationSec) || 0,
    view: Number(it.view) || 0,
    pub: Number(it.pub) || 0,
    fans: Number(it.fans) || 0,
    desc: it.desc || '',
    meta: ''
  };
}

export default {
  data: function () {
    const sw = envNum('deviceWidth', 960);
    const shh = envNum('deviceHeight', 266);
    return {
      mode: 'browse',
      tab: 'rcmd',
      stype: 'video',
      mtab: 'uploads',
      qn: 80,
      recSrc: 'web',
      recAnon: true,
      searchPage: 1,
      authorPage: 1,
      browseKey: 0,
      dlAll: false,
      dlAllTotal: 0,
      keyword: '',
      toast: '',
      nativeFail: false,
      logOpen: false,
      logLines: [],
      msg2: '',
      emptyText: '加载中…',
      ic: ICO,
      N: {
        ico: Math.round(sw * 0.037),
        nav: Math.round(sw * 0.041),
        logo: Math.round(sw * 0.052),
        wm: Math.round(sw * 0.096),
        wmh: Math.round((sw * 0.096) / 2.134),
        av: Math.round(shh * 0.13),
        fz: Math.round(shh * 0.16),
        cw: Math.round(sw * 0.26),
        ch: Math.round((sw * 0.26 * 9) / 16),
        cmtPic: Math.round(sw * 0.115),
        acw: Math.round(sw * 0.15),
        dcw: Math.round(sw * 0.36),
        dch: Math.round((sw * 0.36 * 9) / 16),
        rcw: Math.round(sw * 0.1),
        rch: Math.round((sw * 0.1 * 9) / 16),
        qr: Math.round(sw * 0.16),
        spWm: Math.round(sw * 0.12),
        spWmh: Math.round((sw * 0.12) / 2.134)
      },
      pageIdx: 0,
      feedPage: 1,
      moreBusy: false,
      pageSize: 3,
      list: [],
      searchList: [],
      author: { mid: '', name: '', face: '', fansText: '', videosText: '' },
      authorItems: [],
      mine: { mid: 0, name: '', face: '' },
      offline: false,
      searched: false,
      hist: [],
      histMax: 10,
      detailFrom: 'browse',
      authorFrom: 'browse',
      tapLock: 0,
      srcMode: 'browse',
      srcAuthor: '',
      rowScrollX: 0,
      cmtOpen: false,
      mineItems: [],
      favFolders: [],
      favId: 0,
      detail: { title: '', cover: '', ownerName: '', ownerFace: '', ownerMid: '', desc: '', pages: [], subText: '', statText: '', replyText: '' },
      related: [],
      replies: [],
      hotList: [],
      hotBusy: false,
      hotEmptyText: '',
      feedEmptyText: '',
      hotPage: 1,
      cmtPage: 1,
      cmtMoreBusy: false,
      cmtAll: [],
      cmtBvid: '',
      cmtEmpty: '',
      toastAn: 1,
      an: { detail: 1, cmt: 1, log: 1, qr: 1, zoom: 1, view: 1, settings: 1 },
      ty: { detail: 0, cmt: 0, log: 0, qr: 0, zoom: 0, view: 0, settings: 0 },
      stg: 1,
      cmtStg: 1,
      searchBusy: false,
      searchTip: '',
      searchBar: 6,
      pulse: 0,
      dots: [0, 1, 2],
      dlShown: 0,
      shimmer: 0,
      zoomSrc: '',
      curCid: 0,
      dl: null,
      dlId: '',
      dlDone: false,
      busy: false,
      me: { face: '', mid: 0, name: '' },
      loginText: '未登录',
      loggedIn: false,
      qrOpen: false,
      qrImg: '',
      splash: false,
      spPage: 0,
      spTexts: [
        "左侧三个键：视频 / 搜索 / 设置",
        "点视频进详情，选下载位置后点下载",
        "建议搭配 LoliMedia 一起用：下到 LoliMedia 的视频能直接在它里面播放。它和本应用共用同一个后台进程、页面读的是缓存索引，所以下载完要点「重启刷新」让它重新读取（本应用会一起关闭，约 16 秒后自动回到 LoliMedia）"
      ],
      qrSegs: [],
      qrCanvasStyle: { width: '147px', height: '147px' },
      qrMsg: '',
      qrCode: '',
      qrTimer: null,
      dlJustDone: false,
    };
  },
  computed: {
    spText: function () {
      const arr = this.spTexts || [];
      return arr[this.spPage] || '';
    },
    rowItems: function () {
      const m = this.mode === 'detail' ? this.detailFrom : this.mode;
      if (m === 'search') return this.searchList;
      if (m === 'author') return this.authorItems;
      if (m === 'mine') return this.mineItems;
      return this.list;
    },
    pageTotal: function () {
      const n = this.rowItems.length;
      const size = this.pageSize || 3;
      return Math.max(1, Math.ceil(n / size));
    },
    pageItems: function () {
      const all = this.rowItems;
      const size = this.pageSize;
      const start = this.pageIdx * size;
      return all.slice(start, start + size);
    },
    dlFillStyle: function () {
      const p = Math.max(0, Math.min(100, Math.round(Number(this.dlShown) || 0)));
      return { width: p + '%' };
    },
    dlShineStyle: function () {
      const left = Math.round((Number(this.shimmer) || 0) * 22);
      return { left: left + 'vw' };
    },
    dlPhaseText: function () {
      const d = this.dl || {};
      const m = String(d.message || '');
      if (d.phase === 'download') {
        const p = Math.max(0, Math.min(100, Math.round(Number(this.dlShown) || 0)));
        return '下载中 ' + p + '%';
      }
      if (d.phase === 'resolve') return '获取播放地址…';
      if (d.phase === 'probe') return '探测文件大小…';
      if (d.phase === 'merge') return '合并音视频…';
      if (d.phase === 'cover') return '下载封面…';
      if (d.phase === 'index') return '写入索引…';
      if (d.phase === 'start') return '准备下载…';
      return m || '处理中…';
    },
    dlSizeText: function () {
      const d = this.dl || {};
      const done = Number(d.doneBytes) || 0;
      const total = Number(d.totalBytes) || 0;
      if (done <= 0 && total <= 0) return '';
      if (total > 0) return '已下 ' + fmtBytes(done) + ' / 共 ' + fmtBytes(total);
      return '已下 ' + fmtBytes(done);
    },
    dlSpeedText: function () {
      const d = this.dl || {};
      if (d.phase !== 'download') return '';
      const sp = Number(d.speed) || 0;
      if (sp <= 0) return '';
      return '速度 ' + fmtBytes(sp) + '/s';
    }
  },
  watch: {
    // 列表从空变满时触发逐张入场（"加载更多"是追加，不重播，避免整屏闪）
    list: function (v, o) { if (!o || !o.length) this.playStagger(); },
    hotList: function (v, o) { if (!o || !o.length) this.playStagger(); },
    searchList: function (v, o) { if (!o || !o.length) this.playStagger(); },
    authorItems: function (v, o) { if (!o || !o.length) this.playStagger(); },
    mineItems: function (v, o) { if (!o || !o.length) this.playStagger(); },
    cmtAll: function (v, o) { if (!o || !o.length) this.playCmtStagger(); }
  },
  mounted: function () {
    logWarn('BD mounted');

  

    this.boot();

    this.checkSplash();

  },
  onShow: function () {
    if (!this.dlId) return;
    this.syncDl();
  },
  beforeDestroy: function () {
    if (this.timer) clearInterval(this.timer);
    this.timer = 0;
    if (this.shineTimer) clearTimeout(this.shineTimer);
    this.shineTimer = 0;
    if (this.pulseTimer) clearTimeout(this.pulseTimer);
    this.pulseTimer = 0;
    if (this.sbTimer) clearTimeout(this.sbTimer);
    this.sbTimer = 0;
  },
  methods: {
    fmtItem: function (it) {
      const o = plain(it);
      if (o.kind === 'author') {
        o.meta = fmtCount(o.fans || o.view) + ' 粉丝';
        return o;
      }
      o.meta = (o.up || '') + (o.view ? ' · ' + fmtCount(o.view) : '') + (o.pub ? ' · ' + dateText(o.pub) : '');
      return o;
    },
    // 启动时清一次历史中间文件（.dl_*、.work），6 小时内不重复扫
    cleanupOnce: async function () {
      const path = '/userdisk/bili_downloader/.clean_at';
      try {
        const t = await readText(path, 1200);
        const last = parseInt(String(t || '0'), 10) || 0;
        if (Date.now() - last < 6 * 3600 * 1000) return;
      } catch (e) {}
      try {
        cleanAllLegacy();
        writeTextAtomic(path, String(Date.now()));
      } catch (e) {}
    },
    openLog: async function () {
      this.animIn('log');
      this.logOpen = true;
      await this.refreshLog();
    },
    closeLog: function () {
      this.logOpen = false;
    },
    refreshLog: async function () {
      try {
        this.logLines = await tailLines(80);
      } catch (e) {
        this.logLines = ['读取日志失败：' + ((e && e.message) || e)];
      }
    },
    doClearLog: async function () {
      try {
        clearLogFile();
        flushLog();
      } catch (e) {}
      await this.refreshLog();
      this.say('日志已清空');
    },
    doCleanJunk: function () {
      try {
        cleanAllLegacy();
      } catch (e) {}
      this.say('已清理中间文件');
    },
    boot: async function () {
      if (this.booted) return;
      this.booted = true;      this.loadDlSettings();
      // 原生能力探底：fs 与 penio 都不可用时给出明确提示（而不是白屏/静默失败）
      try {
        const nb = await probeNative();
        logWarn('BD native=' + nb.kind);
        if (nb.kind === 'none') {
          this.nativeFail = true;
          return;
        }
      } catch (e) {}
      this.cleanupOnce();
      await this.loadCfg();
      await this.loadHist();
      logWarn('BD hist n=' + this.hist.length + ' first=' + (this.hist[0] || ''));

      try {
        await ensureSession();
      } catch (e) {}
      this.applySession();

      this.loadList();
    },
    applySession: function () {
      const s = sessionState();
      this.loggedIn = s.isLogin === true;
      this.loginText = s.isLogin
        ? '已登录：' + (s.uname || s.mid) + (s.source === 'loli' ? '（借用 LoliMedia）' : '')
        : '未登录（仅可浏览 480P）';
      this.me = { face: normalizeImageUrl(s.face || ''), mid: s.mid, name: s.uname || '' };
    },
    loadDlSettings: async function () {
      try {
        const r = await $falcon.jsapi.storage.getStorage({ key: 'bd_settings' });
        const t = r && typeof r.data === 'string' ? r.data : '';
        if (t) {
          const j = JSON.parse(t);
          if (j && j.qn) this.qn = Number(j.qn) || 80;
        }
      } catch (e) {}
    },
    saveQn: function () {
      try {
        $falcon.jsapi.storage.setStorage({ key: 'bd_settings', data: JSON.stringify({ qn: this.qn }) });
      } catch (e) {}
    },
    setQn: function (v) {
      this.qn = v;
      this.saveQn();
      this.say('清晰度已设为 ' + (v === 80 ? '1080P' : v === 64 ? '720P' : '480P'));
    },
    say: function (m) {
      const self = this;
      this.toast = m;
      this.toastAn = 0.2;
      tween(180, easeOutBack, function (p) { self.toastAn = p; }, null);
      if (this.toastTimer) clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(function () {
        self.toast = '';
      }, 2600);
    },
    goBrowse: function () {
      this.mode = 'browse';
      this.viewSwitch('view');
      if (!this.list.length) this.loadList();
      else this.playStagger();
    },
    goSearch: function () {
      this.playStagger();
      this.mode = 'search';
      this.viewSwitch('view');
      if (this.searchList.length) this.playStagger();
    },
    goSettings: function () {
      this.mode = 'settings';
      this.applySession();
      this.playStagger();
      this.viewSwitch('settings');
    },
    goMine: function () {
      this.mode = 'mine';
      this.mtab = 'uploads';
      this.loadMine();
      this.viewSwitch('view');
    },
    closeMine: function () {
      this.mode = 'browse';
      this.viewSwitch('view');
      this.playStagger();
    },
    closeAuthor: function () {
      const back = this.authorFrom || this.srcMode || 'browse';
      this.mode = (back === 'author') ? 'browse' : back;
      this.tapLock = Date.now() + 300;
      logWarn('BD author back to ' + this.mode);
      this.viewSwitch('view');
      this.playStagger();
    },
    openCmt: function () {
      this.cmtOpen = true;
      this.animIn('cmt');
      // 评论区必须跟视频绑定：换了视频就清空重拉，避免把上一个视频的评论显示出来
      const bv = String(this.detail.bvid || '');
      if (this.cmtBvid !== bv) {
        this.cmtBvid = bv;
        this.cmtAll = [];
        this.replies = [];
        this.cmtEmpty = '';
        this.cmtPage = 1;
        this.cmtTok = (this.cmtTok || 0) + 1;
      }
      logWarn('BD cmt open bvid=' + bv + ' n=' + this.cmtAll.length);
      this.playCmtStagger();
      if (!this.cmtAll.length) {
        if (Number(this.detail.aid)) {
          this.loadCmt(1, false);
        } else {
          // 详情还没回来（或本地占位）：aid 未就绪，等一下再拉，避免用 oid=0 拉到别的数据
          this.cmtEmpty = '正在读取视频信息…';
          const self2 = this;
          let tries = 0;
          const tick = function () {
            tries++;
            if (!self2.cmtOpen) return;
            if (String(self2.detail.bvid || '') !== bv) return;
            if (Number(self2.detail.aid)) {
              self2.cmtEmpty = '';
              self2.loadCmt(1, false);
              return;
            }
            if (tries >= 12) {
              self2.cmtEmpty = '拿不到视频信息，稍后重试';
              return;
            }
            setTimeout(tick, 400);
          };
          setTimeout(tick, 400);
        }
      }
    },
    closeCmt: function () {
      const self = this;
      this.animOut('cmt', function () { self.cmtOpen = false; });
    },
    loadCmt: async function (pn, append) {
      const self = this;
      if (this.cmtMoreBusy) return;
      this.cmtMoreBusy = true;
      // 换视频后旧请求可能还在路上：用 token + aid 双重校验，晚到的响应直接丢弃
      const aid = Number(this.detail.aid) || 0;
      const bvid = String(this.detail.bvid || '');
      const tok = (this.cmtTok || 0) + 1;
      this.cmtTok = tok;
      this.cmtEmpty = append ? this.cmtEmpty : '';
      try {
        const r = await fetchReplies(aid, pn, 20);
        if (this.cmtTok !== tok || (Number(this.detail.aid) || 0) !== aid || String(this.detail.bvid || '') !== bvid || this.cmtBvid !== bvid) {
          logWarn('BD cmt stale drop bvid=' + bvid + ' page=' + pn);
          this.cmtMoreBusy = false;
          return;
        }
        logWarn('BD cmt page=' + pn + ' ok=' + (r && r.ok) + ' n=' + ((r && r.items) ? r.items.length : -1) + ' count=' + ((r && r.count) || 0));
        if (r && r.ok) {
          this.cmtPage = pn;
          const items = r.items || [];
          this.cmtAll = append ? this.cmtAll.concat(items) : items;
          this.replies = this.cmtAll;
          this.cmtEmpty = this.cmtAll.length ? '' : '暂无评论';
          let pics = 0;
          this.cmtAll.forEach(function (c) { pics += (c.pics ? c.pics.length : 0); });
          logWarn('BD cmt pics=' + pics + ' total=' + this.cmtAll.length);
          if (r.count && this.detail) this.detail.replyText = fmtCount(r.count);
          this.playCmtStagger();
          this.say('评论 ' + this.cmtAll.length + ' 条');
        } else {
          this.cmtEmpty = (r && r.message) ? ('评论加载失败：' + r.message) : '评论加载失败';
        }
      } catch (e) {
        logWarn('BD cmt err ' + ((e && e.message) || e));
        this.cmtEmpty = '评论加载失败';
      }
      this.cmtMoreBusy = false;
    },
    loadCmtMore: function () {
      this.loadCmt((this.cmtPage || 1) + 1, true);
    },
    zoomShow: function (src) {
      this.zoomSrc = String(src || '');
      if (this.zoomSrc) this.animIn('zoom');
      logWarn('BD zoom open');
    },
    closeZoom: function () {
      const self = this;
      this.animOut('zoom', function () { self.zoomSrc = ''; });
    },
    animIn: function (name) {
      const self = this;
      if (!this.an || this.an[name] == null) return;
      this.an[name] = 0.02;
      this.ty[name] = 20;
      tween(200, easeOutCubic, function (p) {
        self.an[name] = p;
        self.ty[name] = Math.round((1 - p) * 20);
      }, null);
    },
    animOut: function (name, done) {
      const self = this;
      if (!this.an || this.an[name] == null) { if (done) done(); return; }
      const from = this.an[name] || 1;
      tween(150, easeOutCubic, function (p) {
        self.an[name] = from * (1 - p);
        self.ty[name] = Math.round(p * 16);
      }, function () { if (done) done(); });
    },
    // 列表/面板整块淡入（opacity + translateY，Weex 上最稳的两条属性）
    viewIn: function (name) {
      const self = this;
      if (!this.an || this.an[name] == null) return;
      this.ty[name] = 12;
      this.an[name] = 0.1;
      tween(240, easeOutCubic, function (p) {
        self.an[name] = 0.1 + 0.9 * p;
        self.ty[name] = Math.round(12 * (1 - p));
      }, function () { self.an[name] = 1; self.ty[name] = 0; });
    },
    // 面板切换：先淡出再淡入，避免内容硬切
    viewSwitch: function (name) {
      const self = this;
      if (!this.an || this.an[name] == null) return;
      tween(110, easeOutCubic, function (p) {
        self.an[name] = 1 - 0.9 * p;
        self.ty[name] = Math.round(p * 6);
      }, function () { self.viewIn(name); });
    },
    // 卡片逐张入场：stg 从 0 跑到 1，每张按索引错开
    playStagger: function () {
      const self = this;
      this.stg = 0;
      tween(320, easeOutCubic, function (p) { self.stg = p; }, function () { self.stg = 1; });
    },
    // 追加项（加载更多）用软入场：前几张已经是不透明，只有新加的会淡入
    playStaggerSoft: function () {
      const self = this;
      this.stg = 0.5;
      tween(260, easeOutCubic, function (p) { self.stg = 0.5 + 0.5 * p; }, function () { self.stg = 1; });
    },
    playCmtStagger: function () {
      const self = this;
      this.cmtStg = 0;
      tween(300, easeOutCubic, function (p) { self.cmtStg = p; }, function () { self.cmtStg = 1; });
    },
    cardStyle: function (i) {
      const st = Number(this.stg);
      const s = isFinite(st) ? st : 1;
      // 每张卡片错开入场，但必须在 stg=1 时全部到达不透明
      // （旧写法 (s - i*0.16)/0.7 会让第 7 张往后永远停在 12% 不透明度 → 越往右越暗）
      const idx = Math.max(0, Number(i) || 0);
      const start = Math.min(0.55, idx * 0.05);
      const dur = Math.max(0.12, 1 - start);
      const k = Math.max(0, Math.min(1, (s - start) / dur));
      const e = easeOutCubic(k);
      return { opacity: 0.12 + 0.88 * e, transform: 'translateY(' + Math.round(16 * (1 - e)) + 'px)' };
    },
    cmtStyle: function (i) {
      const st = Number(this.cmtStg);
      const s = isFinite(st) ? st : 1;
      const idx = Math.max(0, Number(i) || 0);
      const start = Math.min(0.5, idx * 0.04);
      const dur = Math.max(0.12, 1 - start);
      const k = Math.max(0, Math.min(1, (s - start) / dur));
      const e = easeOutCubic(k);
      return { opacity: 0.15 + 0.85 * e, transform: 'translateY(' + Math.round(10 * (1 - e)) + 'px)' };
    },
    // 搜索等待的三点跳动
    dotStyle: function (d) {
      const ph = ((Number(this.pulse) || 0) + (d || 0) * 0.3) % 1;
      const k = ph < 0.5 ? ph * 2 : (1 - ph) * 2;
      return { opacity: 0.3 + 0.7 * k, transform: 'translateY(' + Math.round(-1 - 3 * k) + 'px)' };
    },
    startPulse: function () {
      const self = this;
      if (this.pulseTimer) return;
      const step = function () {
        self.pulse = ((Number(self.pulse) || 0) + 0.06) % 1;
        self.pulseTimer = setTimeout(step, 50);
      };
      this.pulseTimer = setTimeout(step, 50);
    },
    stopPulse: function () {
      if (this.pulseTimer) { clearTimeout(this.pulseTimer); this.pulseTimer = 0; }
      this.pulse = 0;
    },
    // 搜索等待条：慢慢爬到 92%，结果回来再补到 100%
    startSearchBar: function () {
      const self = this;
      this.searchBar = 6;
      if (this.sbTimer) clearTimeout(this.sbTimer);
      const step = function () {
        const cur = Number(self.searchBar) || 0;
        const next = cur + Math.max(0.7, (92 - cur) * 0.06);
        self.searchBar = next > 92 ? 92 : next;
        if (self.searchBusy) self.sbTimer = setTimeout(step, 60);
      };
      this.sbTimer = setTimeout(step, 60);
    },
    stopSearchBusy: function () {
      const self = this;
      if (this.sbTimer) { clearTimeout(this.sbTimer); this.sbTimer = 0; }
      this.searchBar = 100;
      this.stopPulse();
      setTimeout(function () {
        self.searchBusy = false;
        self.searchBar = 6;
      }, 240);
    },
    // 进度条上的流动高光
    startShine: function () {
      const self = this;
      if (this.shineTimer) return;
      const step = function () {
        self.shimmer = ((Number(self.shimmer) || 0) + 0.03) % 1;
        self.shineTimer = setTimeout(step, 40);
      };
      this.shineTimer = setTimeout(step, 40);
    },
    stopShine: function () {
      if (this.shineTimer) { clearTimeout(this.shineTimer); this.shineTimer = 0; }
      this.shimmer = 0;
    },
    // 下载状态统一入口：进度条平滑跟随，顺便开/关高光
    setDl: function (d) {
      const self = this;
      const prev = Number(this.dlShown) || 0;
      const o = d || {};
      const p = Math.max(0, Math.min(1, Number(o.progress) || 0)) * 100;
      this.dl = o;
      if (p < prev) this.dlShown = p;
      tween(260, easeOutCubic, function (k) {
        self.dlShown = prev + (p - prev) * k;
      }, function () { self.dlShown = p; });
      if (o.phase === 'download') this.startShine();
      else this.stopShine();
    },
    closeDetail: function () {
      this.tapLock = Date.now() + 400;
      const back = this.srcMode || this.detailFrom || 'browse';
      logWarn('BD detail back to ' + back + ' (from ' + this.detailFrom + ')');
      this.mode = back;
      this.dlId = '';
      this.dl = null;
      this.dlShown = 0;
      this.dlDone = false;
      this.cmtOpen = false;
      this.cmtAll = [];
      this.replies = [];
      this.cmtEmpty = '';
      this.cmtPage = 1;
      this.cmtMoreBusy = false;
      this.cmtTok = (this.cmtTok || 0) + 1;
      this.stopShine();
      this.viewSwitch('view');
      this.playStagger();
    },
    // 搜索历史（落文件 /userdisk/bili_downloader/hist.json，最多 histMax 条，最近一次在最前）
    loadHist: async function () {
      try {
        const t = await readText(HIST_FILE, 3000);
        if (!t) { this.hist = []; return; }
        const arr = JSON.parse(t);
        this.hist = Array.isArray(arr) ? arr.slice(0, this.histMax) : [];
      } catch (e) {
        this.hist = [];
      }
    },
    saveHist: function () {
      try {
        mkdirp(HIST_DIR);
        const self = this;
        writeTextAtomic(HIST_FILE, JSON.stringify(this.hist)).then(function () {}, function () {});
      } catch (e) {}
    },
    pushHist: function (kw) {
      const k = String(kw || '').trim();
      if (!k) return;
      const out = [k];
      this.hist.forEach(function (h) { if (h !== k && out.length < this.histMax) out.push(h); }, this);
      this.hist = out;
      this.saveHist();
    },
    clearHist: function () {
      this.hist = [];
      this.saveHist();
      this.say('已清空搜索历史');
    },
    quickSearch: function (kw) {
      this.keyword = kw;
      this.doSearch();
    },
    onRowScroll: function (e) {
      const o = e && (e.contentOffset || e);
      if (!o) return;
      const x = o.x !== undefined ? o.x : o.left;
      if (x !== undefined && x !== null) this.rowScrollX = Number(x) || 0;
    },
    restoreRowScroll: function () {
      const x = Number(this.rowScrollX) || 0;
      try {
        const el = this.$refs && this.$refs.searchRow;
        if (el && typeof el.scrollTo === 'function') {
          el.scrollTo({ x: x, y: 0 });
          logWarn('BD scroll restore x=' + x + ' ok=true');
        } else {
          logWarn('BD scroll restore x=' + x + ' ok=false el=' + typeof el);
        }
      } catch (e) {
        logWarn('BD scroll restore err ' + ((e && e.message) || e));
      }
    },
    setTab: function (t) {
      if (this.tab === t) return;
      this.tab = t;
      this.playStagger();
      this.viewSwitch('view');
      logWarn('BD tab -> ' + t + ' rcmd=' + this.list.length + ' hot=' + this.hotList.length);
      if (t === 'hot' && !this.hotList.length) this.loadHot();
      else if (t === 'rcmd' && !this.list.length) this.loadList();
    },
    setStype: function (t) {
      this.stype = t;
      if (this.keyword) this.doSearch();
    },
    setMtab: function (t) {
      if (this.mtab === t) return;
      this.mtab = t;
      this.playStagger();
      if (t === 'favs' && !this.favFolders.length) this.loadFavs();
      else this.fillMine();
    },
    loadList: async function () {
      const c = getClient();
      this.emptyText = '加载中…';
      this.pageIdx = 0;
      this.feedPage = 1;
      this.lastFeedErr = null;
      logWarn('BD list start tab=' + this.tab + ' anon=' + this.recAnon + ' src=' + this.recSrc);
      // 降级链：按设置取推荐 → 换另一种身份再取 → 热门兜底 → 上次缓存
      const plans = [
        { tag: this.recAnon !== false ? 'rcmd-anon' : 'rcmd-login', alt: false },
        { tag: this.recAnon !== false ? 'rcmd-login' : 'rcmd-anon', alt: true },
        { tag: 'popular', alt: false }
      ];
      for (let i = 0; i < plans.length; i++) {
        const pl = plans[i];
        let r;
        if (pl.tag === 'popular') {
          r = await withTimeout(fetchPopular(c, 1), 12000, { ok: false, message: '网络超时' });
        } else {
          r = await withTimeout(fetchRecommended(c, 1, this.feedOpts(pl.alt)), 12000, { ok: false, message: '网络超时' });
        }
        r = r || { ok: false, stage: 'empty' };
        this.logFeed(pl.tag, r);
        if (r.ok && r.items && r.items.length) {
          this.applyFeed(r, pl.tag);
          return;
        }
        this.lastFeedErr = r;
        if (i === 0) logWarn('BD feed fallback: ' + (r.message || r.stage));
      }
      const cached = await this.loadFeedCache();
      if (cached && cached.length) {
        this.list = cached;
        this.emptyText = '';
        this.say('没取到新内容，先显示上次的');
        logWarn('BD feed cache used n=' + cached.length);
        return;
      }
      this.list = [];
      this.emptyText = this.feedErrorText(this.lastFeedErr);
    },
    logFeed: function (tag, r) {
      const n = r && r.items ? r.items.length : -1;
      const code = r && typeof r.code === 'number' ? r.code : 0;
      logWarn('BD feed ' + tag + ' ok=' + (r && r.ok) + ' n=' + n + ' code=' + code + ' msg=' + ((r && (r.message || r.stage)) || '-'));
      logLine('FEED', tag + ' ok=' + (r && r.ok) + ' n=' + n + (r && r.message ? ' msg=' + r.message : ''));
    },
    applyFeed: function (r, tag) {
      try {
        this.list = (r.items || []).map(this.fmtItem);
      } catch (me) {
        logWarn('BD map err ' + ((me && me.message) || me));
      }
      this.feedEmptyText = this.list.length ? '' : '没有内容';
      this.emptyText = this.feedEmptyText;
      this.playStagger();
      logWarn('BD list ' + this.list.length + ' via=' + tag + ' first=' + (this.list[0] ? this.list[0].title.slice(0, 12) : '-'));
      if (this.list.length) this.saveFeedCache(this.list);
      const want = this.recAnon !== false ? 'rcmd-anon' : 'rcmd-login';
      if (tag !== want && this.list.length) this.say(tag === 'popular' ? '推荐不可用，已切到热门' : '已换一种身份取到内容');
    },
    feedErrorText: function (r) {
      const mm = String((r && (r.message || r.stage)) || '');
      if (r && r.stage === 'risk') return 'B站要求人机校验（风控），稍后点刷新重试';
      if (r && r.code === -101) return '登录已过期，请到设置里重新扫码登录';
      if (mm.indexOf('JSON') >= 0 || mm.indexOf('超时') >= 0 || mm.indexOf('NET_') >= 0) return '网络不可用，请检查 Wi-Fi 后点刷新';
      return mm || '加载失败，请点刷新';
    },
    loadFeedCache: async function () {
      const t = await readText(FEED_CACHE_FILE, 6000);
      if (!t) return null;
      let j = null;
      try { j = JSON.parse(t); } catch (e) { return null; }
      const items = j && j.items;
      if (!items || !items.length) return null;
      const age = Date.now() - (Number(j.at) || 0);
      if (age > 7 * 24 * 3600 * 1000) return null;
      return items;
    },
    saveFeedCache: function (items) {
      try {
        writeTextAtomic(FEED_CACHE_FILE, JSON.stringify({ at: Date.now(), items: items.slice(0, 40) }));
      } catch (e) {
        logWarn('BD feed cache save err ' + ((e && e.message) || e));
      }
    },
    loadHot: async function () {
      const c = getClient();
      this.hotEmptyText = '加载中…';
      this.hotPage = 1;
      logWarn('BD hot start');
      const r0 = await withTimeout(fetchPopular(c, 1), 12000, { ok: false, message: '网络超时，请点刷新' });
      this.logFeed('hot', r0);
      if (r0 && r0.ok && r0.items && r0.items.length) this.hotApply(r0.items, false);
      else this.hotEmptyText = this.feedErrorText(r0);
    },
    hotApply: function (items, append) {
      const mapped = (items || []).map(this.fmtItem);
      if (!append) {
        this.hotList = mapped;
        this.playStagger();
        return;
      }
      const seen = {};
      this.hotList.forEach(function (it) { seen[it.key] = 1; });
      const add = [];
      mapped.forEach(function (it) { if (!seen[it.key]) { seen[it.key] = 1; add.push(it); } });
      this.hotList = this.hotList.concat(add);
    },
    hotMore: async function () {
      if (this.hotBusy) return;
      this.hotBusy = true;
      const next = (this.hotPage || 1) + 1;
      logWarn('BD hot more page=' + next);
      try {
        const r = await withTimeout(fetchPopular(getClient(), next), 12000, { ok: false, message: '网络超时' });
        if (r && r.ok && r.items && r.items.length) {
          const before = this.hotList.length;
          this.hotApply(r.items, true);
          this.hotPage = next;
          this.say('已追加 ' + (this.hotList.length - before) + ' 个视频');
        } else {
          this.say((r && (r.message || r.stage)) || '没有更多了');
        }
      } catch (e) {
        logWarn('BD hot more err ' + ((e && e.message) || e));
      }
      this.hotBusy = false;
    },
    loadMore: async function () {
      if (this.moreBusy) return;
      const self = this;
      const c = getClient();
      this.moreBusy = true;
      const next = (this.feedPage || 1) + 1;
      logWarn('BD more page=' + next + ' tab=rcmd');
      try {
        const p = fetchRecommended(c, next, this.feedOpts());
        const r = await withTimeout(p, 12000, { ok: false, message: '网络超时' });
        logWarn('BD more resp ok=' + (r && r.ok) + ' n=' + (r && r.items ? r.items.length : -1));
        if (r && r.ok && r.items && r.items.length) {
          const seen = {};
          this.list.forEach(function (it) { seen[it.key] = 1; });
          const add = [];
          r.items.forEach(function (it) {
            if (!seen[it.key]) { seen[it.key] = 1; add.push(it); }
          });
          this.list = this.list.concat(add.map(this.fmtItem));
          this.feedPage = next;
          if (add.length) this.playStaggerSoft();
          this.say('已追加 ' + add.length + ' 个视频');
        } else {
          this.say((r && (r.message || r.stage)) || '没有更多了');
        }
      } catch (e) {
        logWarn('BD more err ' + ((e && e.message) || e));
        this.say('加载失败');
      }
      this.moreBusy = false;
    },
    onMore: function () {
      if (this.mode === 'search') {
        this.searchMore();
        return;
      }
      this.loadMore();
    },
    searchMore: async function () {
      if (this.moreBusy) return;
      const next = (this.searchPage || 1) + 1;
      this.moreBusy = true;
      logWarn('BD search more page=' + next);
      try {
        const mixin = await ensureMixin();
        const r = await withTimeout(searchBili(getClient(), mixin, this.keyword, next, this.stype), 12000, { ok: false, message: '超时' });
        if (r && r.ok && r.items && r.items.length) {
          const seen = {};
          this.searchList.forEach(function (it) { seen[it.key] = 1; });
          const add = [];
          r.items.forEach(function (it) { if (!seen[it.key]) { seen[it.key] = 1; add.push(it); } });
          this.searchList = this.searchList.concat(add.map(this.fmtItem));
          this.searchPage = next;
          if (add.length) this.playStaggerSoft();
          this.say('已追加 ' + add.length + ' 条');
        } else {
          this.say((r && (r.message || r.stage)) || '没有更多了');
        }
      } catch (e) {
        logWarn('BD search more err ' + ((e && e.message) || e));
      }
      this.moreBusy = false;
    },
    authorMore: async function () {
      if (this.moreBusy) return;
      const next = (this.authorPage || 1) + 1;
      this.moreBusy = true;
      logWarn('BD author more page=' + next + ' mid=' + this.author.mid);
      try {
        const r = await withTimeout(fetchAuthorVideos(this.author.mid, next), 12000, { ok: false, message: '超时' });
        if (r && r.ok && r.items && r.items.length) {
          const seen = {};
          this.authorItems.forEach(function (it) { seen[it.key] = 1; });
          const add = [];
          r.items.forEach(function (it) { if (!seen[it.key]) { seen[it.key] = 1; add.push(it); } });
          this.authorItems = this.authorItems.concat(add.map(this.fmtItem));
          this.authorPage = next;
          this.say('已追加 ' + add.length + ' 个视频');
        } else {
          this.say((r && (r.message || r.stage)) || '没有更多了');
        }
      } catch (e) {
        logWarn('BD author more err ' + ((e && e.message) || e));
      }
      this.moreBusy = false;
    },
    shiftPage: function (d) {
      const total = Math.max(1, Math.ceil(this.rowItems.length / this.pageSize));
      let n = this.pageIdx + d;
      if (n < 0) n = 0;
      if (n > total - 1) n = total - 1;
      this.pageIdx = n;
      logWarn('BD page ' + (n + 1) + '/' + total + ' n=' + this.rowItems.length);
    },
    refreshList: function () {
      this.say('刷新中…');
      logWarn('BD refresh tab=' + this.tab);
      if (this.tab === 'hot') {
        this.hotList = [];
        this.loadHot();
      } else {
        this.list = [];
        this.loadList();
      }
    },
    feedOpts: function (alt) {
      // 2026-12-05：匿名推荐改为「带 buvid3 指纹、不带 SESSDATA」。
      // alt=true 时取反身份（首选失败后换一种身份重试）。
      const st = sessionState() || {};
      let anonCookie = '';
      if (st.buvid3) anonCookie = 'buvid3=' + st.buvid3 + (st.buvid4 ? '; buvid4=' + st.buvid4 : '');
      const anon = alt ? !(this.recAnon !== false) : this.recAnon !== false;
      return {
        noCookie: anon,
        anonCookie: anonCookie,
        src: this.recSrc,
        ua: this.recSrc === 'mobile' ? MOBILE_UA : ''
      };
    },
    setRecSrc: function (v) {
      this.recSrc = v === 'mobile' ? 'mobile' : 'web';
      this.saveCfg();
      this.list = [];
      this.loadList();
    },
    toggleRecAnon: function () {
      this.recAnon = !this.recAnon;
      this.saveCfg();
      this.list = [];
      this.loadList();
    },
    openSearchInput: async function () {
      const r = await input.open({ value: this.keyword, placeholder: '输入关键词', maxlength: 40 });
      if (r && r.confirmed && r.text) {
        this.keyword = r.text;
        this.doSearch();
      } else if (r && r.error) {
        this.say('输入法不可用：' + r.error);
      }
    },
    noopTap: function () {},
    clearSearch: function () {
      this.keyword = '';
      this.searchList = [];
      this.searched = false;
      this.emptyText = '';
      this.pageIdx = 0;
      logWarn('BD search cleared');
    },
    doSearch: async function () {
      if (!this.keyword) {
        this.say('先输入关键词');
        return;
      }
      this.searched = false;
      this.emptyText = '';
      this.searchList = [];
      this.searchPage = 1;
      this.searchBusy = true;
      this.searchTip = '正在搜索「' + this.keyword + '」';
      this.startPulse();
      this.startSearchBar();
      this.viewSwitch('view');
      // 状态栏上的提示至少显示 700ms：网络太快时也要让用户看到「正在搜索」
      const t0 = Date.now();
      const MIN_BUSY = 700;
      const hold = function (fn) {
        const left = MIN_BUSY - (Date.now() - t0);
        if (left > 0) setTimeout(fn, left);
        else fn();
      };
      try {
        const mixin = await ensureMixin();
        const r = await searchBili(getClient(), mixin, this.keyword, 1, this.stype);
        if (!r || !r.ok) {
          hold(function () {
            this.emptyText = (r && (r.message || r.stage)) || '搜索失败';
            this.stopSearchBusy();
          }.bind(this));
          return;
        }
        hold(function () {
          this.searchList = (r.items || []).map(this.fmtItem);
          this.emptyText = this.searchList.length ? '' : '没有结果';
          this.searched = true;
          this.pushHist(this.keyword);
          this.pageIdx = 0;
          this.playStagger();
          this.stopSearchBusy();
          logWarn('BD search ' + this.searchList.length + ' kw=' + this.keyword + ' type=' + this.stype);
        }.bind(this));
      } catch (e) {
        hold(function () {
          this.emptyText = '搜索异常：' + ((e && e.message) || e);
          this.stopSearchBusy();
        }.bind(this));
      }
    },
    openItem: function (it) {
      if (Date.now() < (this.tapLock || 0)) { logWarn('BD tap locked'); return; }
      if (it.kind === 'author') {
        this.openAuthor(it.mid, it.name, it.face);
        return;
      }
      this.openVideo(it.bvid, it.cid);
    },
    openVideo: async function (bvid, cid) {
      if (Date.now() < (this.tapLock || 0)) { logWarn('BD tap locked video'); return; }
      logWarn('BD detail open bvid=' + bvid + ' cid=' + cid);
      if (this.mode !== 'detail') {
        this.detailFrom = this.mode;
        this.srcMode = this.mode;
        this.srcAuthor = (this.mode === 'author' && this.author) ? String(this.author.mid || '') : '';
        logWarn('BD src mode=' + this.srcMode + ' author=' + this.srcAuthor);
      }
      this.mode = 'detail';
      if (this.cmtOpen) {
        this.cmtOpen = false;
        logWarn('BD cmt closed on video switch');
      }
      this.animIn('detail');
      this.dlId = '';
      this.dl = null;
      this.dlDone = false;
      this.dlJustDone = false;
      this.replies = [];
      this.related = [];
      // 评论区必须跟着视频走：清掉上一个视频的评论/页码，并作废还在路上的请求
      this.cmtAll = [];
      this.cmtBvid = String(bvid || '');
      this.cmtEmpty = '';
      this.cmtPage = 1;
      this.cmtMoreBusy = false;
      this.cmtStg = 0;
      this.cmtTok = (this.cmtTok || 0) + 1;
      this.detail = { bvid: bvid, title: '加载中…', cover: '', ownerName: '', ownerFace: '', ownerMid: '', desc: '', pages: [], subText: '', statText: '', replyText: '' };
      // 先用本地已下载记录占位：离线也能看到视频主页
      const loc = await this.findLocal(bvid);
      if (loc) {
        this.detail = {
          bvid: bvid,
          title: loc.title || bvid,
          cover: loc.cover || '',
          ownerName: loc.author || '',
          ownerFace: '',
          ownerMid: String(loc.authorMid || ''),
          desc: '',
          pages: [],
          duration: loc.duration || 0,
          subText: '本地已下载' + (loc.duration ? (' · 时长 ' + fmtDur(Number(loc.duration) || 0)) : ''),
          statText: '',
          replyText: ''
        };
        this.dlDone = true;
        this.dl = { phase: 'done', progress: 1, target: loc.target, message: loc.target === 'loli' ? '已下载到 LoliMedia' : '已下载到应用文件夹' };
        logWarn('BD detail local hit target=' + loc.target + ' title=' + String(loc.title || '').slice(0, 12));
      }
      try {
        const r = await fetchDetail(bvid);
        if (!r.ok) {
          logWarn('BD detail fail ' + (r.message || ''));
          this.say(loc ? '离线：显示本地已下载信息' : ('详情获取失败：' + (r.message || '')));
          return;
        }
        this.curCid = Number(cid) || r.cid;
        logWarn('BD detail ok title=' + String(r.title).slice(0, 14) + ' pages=' + r.pages.length + ' cid=' + this.curCid);
        const pages = r.pages.map(function (p) {
          return {
            cid: p.cid,
            page: p.page,
            title: p.title,
            duration: p.duration,
            label: 'P' + p.page + ' ' + String(p.title || '').slice(0, 40)
          };
        });
        this.detail = {
          bvid: r.bvid,
          aid: r.aid,
          cid: r.cid,
          title: r.title,
          cover: r.cover,
          ownerName: r.owner.name,
          ownerFace: normalizeImageUrl(r.owner.face),
          ownerMid: r.owner.mid,
          desc: r.desc,
          pages: pages,
          duration: r.duration,
          play: r.stat.view,
          danmaku: r.stat.danmaku,
          pub: Number(r.pubdate) || 0,
          subText: formatCount(r.stat.view) + ' 播放 · 时长 ' + fmtDur(Number(r.duration) || 0) + ' · ' + dateText(r.pubdate) + ' · ' + pages.length + 'P',
          statText: formatCount(r.stat.view) + '播 · ' + formatCount(r.stat.like) + '赞 · ' + formatCount(r.stat.reply) + '评',
          replyText: formatCount(r.stat.reply)
        };
        const rel = await fetchRelated(bvid);
        if (rel && rel.ok) this.related = (rel.items || []).map(this.fmtItem);
        const rep = await fetchReplies(r.aid, 6);
        if (rep && rep.ok) this.replies = rep.items || [];
        await this.checkExisting();
      } catch (e) {
        logWarn('BD detail err ' + ((e && e.message) || e));
        this.say('详情异常：' + ((e && e.message) || e));
      }
    },
    selectPage: function (p) {
      this.curCid = p.cid;
      this.dlId = '';
      this.dl = null;
      this.dlDone = false;
      this.say('已选 P' + p.page);
      this.checkExisting();
    },
    // 在本地索引里找这个稿件（应用库 + LoliMedia 索引）
    findLocal: async function (bvid) {
      const key = String(bvid || '');
      if (!key) return null;
      try {
        const idx = await readIndex();
        for (let i = 0; i < idx.length; i++) {
          const e = idx[i];
          if (String(e.bvid) !== key) continue;
          const f = String(e.videoFile || '');
          if (!f) continue;
          return { target: 'loli', title: e.title || '', author: e.author || '', authorMid: e.author_mid || '', cover: normalizeImageUrl(e.cover || ''), duration: 0, file: f };
        }
      } catch (e) {}
      try {
        const lib = await getLibrary();
        for (let i = 0; i < lib.length; i++) {
          const x = lib[i];
          if (String(x.bvid) !== key) continue;
          return { target: 'app', title: x.title || '', author: x.owner || '', authorMid: x.ownerMid || '', cover: fileSrc(x.coverFile) || normalizeImageUrl(x.cover || ''), duration: x.duration || 0, file: x.file || '' };
        }
      } catch (e) {}
      return null;
    },
    // 目标目录里已有成品时，把详情页切换成「已下载」状态
    checkExisting: async function () {
      if (!this.detail || !this.detail.bvid) return;
      const p = this.currentPage();
      const base = { bvid: this.detail.bvid, title: this.detail.title, pageTitle: p.title };
      let hit = null;
      let tgt = '';
      try {
        hit = await existingOutput({ target: 'loli', bvid: base.bvid, title: base.title, pageTitle: base.pageTitle });
        if (hit) tgt = 'loli';
        if (!hit) { hit = await existingOutput({ target: 'app', bvid: base.bvid, title: base.title, pageTitle: base.pageTitle }); if (hit) tgt = 'app'; }
      } catch (e) {}
      if (hit) {
        this.dlDone = true;
        this.dl = { phase: 'done', progress: 1, target: tgt, message: '已下载 ' + fmtBytes(hit.size) };
        logWarn('BD detail exists size=' + hit.size + ' target=' + tgt);
      }
    },
    openAuthor: async function (mid, fbName, fbFace) {
      this.authorPage = 1;
      const m = String(mid || '');
      if (!m || m === '0') {
        this.say('缺少作者 ID');
        return;
      }
      if (Date.now() < (this.tapLock || 0)) { logWarn('BD tap locked author'); return; }
      if (this.mode === 'author' && String(this.author.mid) === m) { logWarn('BD author same'); return; }
      const from = (this.mode === 'detail') ? 'detail' : (this.mode === 'author' ? (this.authorFrom || 'browse') : (this.mode || 'browse'));
      this.tapLock = Date.now() + 400;
      this.mode = 'author';
      this.authorFrom = from;
      this.author = { mid: m, name: '加载中…', face: '', fansText: '', videosText: '' };
      this.authorItems = [];
      const cacheFile = AUTHOR_CACHE_DIR + '/author_' + m + '.json';
      let cached = null;
      try {
        const txt = await readText(cacheFile, 2500);
        if (txt) cached = JSON.parse(txt);
      } catch (e) {}
      if (cached && cached.info) {
        this.author = {
          mid: m,
          name: cached.info.name || (fbName || '作者'),
          face: normalizeImageUrl(cached.info.face || fbFace || ''),
          fansText: cached.info.fans ? (fmtCount(cached.info.fans) + ' 粉丝') : '',
          videosText: cached.info.count ? (cached.info.count + ' 个投稿') : ''
        };
        if (cached.items && cached.items.length) this.authorItems = cached.items.map(this.fmtItem);
        logWarn('BD author cache n=' + (cached.items ? cached.items.length : 0));
      }
      try {
        const a = await fetchAuthor(m, { name: fbName, face: fbFace });
        if (a && a.ok) {
          this.author = {
            mid: m,
            name: a.name,
            face: normalizeImageUrl(a.face),
            fansText: fmtCount(a.fans) + ' 粉丝',
            videosText: a.archiveCount ? a.archiveCount + ' 个投稿' : ''
          };
        } else {
          this.author = { mid: m, name: fbName || '作者信息不可用', face: normalizeImageUrl(fbFace || ''), fansText: '', videosText: '' };
        }
        const v = await fetchAuthorVideos(m, 1);
        if (!v || !v.ok) {
          logWarn('BD author videos fail ' + ((v && v.message) || ''));
          this.emptyText = (this.authorItems && this.authorItems.length)
            ? '已显示上次结果，点「加载更多」可重试刷新'
            : '暂时取不到投稿（B 站风控），稍后点「加载更多」重试';
        }
        if (v && v.ok) {
          this.authorItems = (v.items || []).map(this.fmtItem);
          if (!this.author.videosText && v.total) this.author.videosText = v.total + ' 个投稿';
          try {
            await mkdirp(AUTHOR_CACHE_DIR);
            await writeTextAtomic(cacheFile, JSON.stringify({
              info: { name: this.author.name, face: this.author.face, fans: (a && a.fans) || 0, count: (v && v.total) || 0 },
              items: this.authorItems,
              at: Date.now()
            }));
            logWarn('BD author cache saved n=' + this.authorItems.length);
          } catch (e) {}
        }
      } catch (e) {
        this.say('作者页异常：' + ((e && e.message) || e));
      }
    },
    loadMine: async function () {
      this.emptyText = '加载中…';
      this.pageIdx = 0;
      this.offline = false;
      try {
        const mi = await fetchMyInfo();
        if (mi && mi.ok) {
          this.mine = { mid: mi.mid, name: mi.name, face: normalizeImageUrl(mi.face) };
          await setCache('mine_info', { mid: mi.mid, name: mi.name, face: mi.face });
          logWarn('BD mine info ok name=' + mi.name + ' mid=' + mi.mid);
        } else {
          // 断网/接口失败：退回上一次成功缓存的账号信息
          const c = await getCache('mine_info', null);
          if (c && (c.mid || c.name)) {
            this.mine = { mid: c.mid || 0, name: c.name || '我的', face: normalizeImageUrl(c.face || '') };
            this.offline = true;
            logWarn('BD mine cache info ' + this.mine.name);
          } else {
            this.say('个人信息不可用：' + ((mi && mi.message) || ''));
          }
        }
        await this.fillMine();
      } catch (e) {
        this.emptyText = '异常：' + ((e && e.message) || e);
      }
    },
    fillMine: async function () {
      const self = this;
      this.emptyText = '加载中…';
      this.pageIdx = 0;
      this.mineItems = [];
      try {
        if (this.mtab === 'uploads') {
          if (!this.mine.mid) {
            this.emptyText = '未登录';
            return;
          }
          const r = await fetchMyVideos(this.mine.mid, 1);
          if (r && r.ok && r.items && r.items.length) {
            this.mineItems = r.items.map(this.fmtItem);
            await setCache('mine_uploads', r.items);
            logWarn('BD mine uploads n=' + this.mineItems.length);
          } else {
            const c = await getCache('mine_uploads', null);
            if (c && c.length) {
              this.mineItems = c.map(this.fmtItem);
              this.offline = true;
              logWarn('BD mine cache uploads n=' + c.length);
            } else {
              this.mineItems = (r && r.ok ? r.items : []).map(this.fmtItem);
            }
          }
          this.emptyText = this.mineItems.length ? '' : '没有投稿';
        } else if (this.mtab === 'favs') {
          if (!this.favFolders.length) {
            await this.loadFavs();
            return;
          }
          const r = await fetchFavItems(this.favId, 1);
          const ck = 'mine_fav_' + this.favId;
          if (r && r.ok && r.items && r.items.length) {
            this.mineItems = r.items.map(this.fmtItem);
            await setCache(ck, r.items);
            logWarn('BD mine fav n=' + this.mineItems.length);
          } else {
            const c = await getCache(ck, null);
            if (c && c.length) {
              this.mineItems = c.map(this.fmtItem);
              this.offline = true;
              logWarn('BD mine cache fav n=' + c.length);
            } else {
              this.mineItems = (r && r.ok ? r.items : []).map(this.fmtItem);
            }
          }
          this.emptyText = this.mineItems.length ? '' : '该收藏夹为空';
        } else {
          const lib = await getLibrary();
          const idx = await readIndex();
          const items = [];
          lib.forEach(function (x) {
            items.push({
              kind: 'video',
              key: 'dl:' + x.file,
              bvid: x.bvid,
              cid: x.cid || 0,
              title: x.title + ' · ' + (x.pageTitle || ''),
              cover: fileSrc(x.coverFile || '') || normalizeImageUrl(x.cover || ''),
              up: x.owner || '',
              meta: '应用文件夹 · ' + fmtBytes(x.size || 0),
              local: x.file
            });
          });
          idx.forEach(function (x) {
            items.push({
              kind: 'video',
              key: 'll:' + x.videoFile,
              bvid: x.bvid,
              cid: 0,
              title: x.title + ' · ' + (x.page_title || ''),
              cover: fileSrc(x.coverFile || '') || normalizeImageUrl(x.cover || ''),
              up: x.author || '',
              meta: 'LoliMedia',
              local: x.videoFile
            });
          });
          this.mineItems = items;
          this.emptyText = items.length ? '' : '还没有下载';
        }
      } catch (e) {
        this.emptyText = '异常：' + ((e && e.message) || e);
      }
      logWarn('BD mine done mtab=' + this.mtab + ' n=' + this.mineItems.length + ' offline=' + this.offline);
    },
    loadFavs: async function () {
      try {
        const r = await fetchFavFolders(this.mine.mid || sessionState().mid);
        let folders = (r && r.ok ? r.folders : []) || [];
        if (folders.length) {
          await setCache('mine_favfolders', folders);
          logWarn('BD mine favfolders n=' + folders.length);
        } else {
          const c = await getCache('mine_favfolders', null);
          if (c && c.length) {
            folders = c;
            this.offline = true;
            logWarn('BD mine cache favfolders n=' + c.length);
          }
        }
        this.favFolders = folders.map(function (f) {
          return { id: f.id, count: f.count, label: f.title + ' ' + f.count };
        });
        if (this.favFolders.length) {
          this.favId = this.favFolders[0].id;
          await this.fillMine();
        } else {
          this.emptyText = '没有收藏夹';
        }
      } catch (e) {
        this.emptyText = '收藏夹异常：' + ((e && e.message) || e);
      }
    },
    pickFav: function (f) {
      this.favId = f.id;
      this.fillMine();
    },
    reloadLogin: async function () {
      await ensureSession();
      this.applySession();
      this.say('已刷新');
    },
    loadCfg: async function () {
      try {
        const t = await readText(CFG_FILE, 3000);
        const o = t ? JSON.parse(t) : null;
        if (o) {
          if (o.qn) this.qn = Number(o.qn) || 80;
          if (o.recSrc === 'mobile' || o.recSrc === 'web') this.recSrc = o.recSrc;
          if (typeof o.recAnon === 'boolean') this.recAnon = o.recAnon;
        }
        logWarn('BD cfg qn=' + this.qn + ' src=' + this.recSrc + ' anon=' + this.recAnon);
      } catch (e) {}
    },
    saveCfg: function () {
      const o = { qn: this.qn, recSrc: this.recSrc, recAnon: this.recAnon };
      try {
        mkdirp('/userdisk/bili_downloader');
        writeTextAtomic(CFG_FILE, JSON.stringify(o));
      } catch (e) {}
      logWarn('BD cfg saved ' + JSON.stringify(o));
    },
    nextSp: function () {
      if (this.spPage < 2) {
        this.spPage = this.spPage + 1;
        logWarn('BD splash page=' + this.spPage);
        return;
      }
      this.finishSplash();
    },
    checkSplash: async function () {
      // 缺原生模块时不弹首次引导页，直接让兜底说明占满屏幕
      try {
        const nb = await probeNative();
        if (nb.kind === 'none') return;
      } catch (e) {}
      try {
        const flag = await readText(SPLASH_FILE, 2000);
        if (String(flag || '').trim() === SPLASH_VER) {
          logWarn('BD splash skip (seen ' + SPLASH_VER + ')');
          return;
        }
      } catch (e) {
        logWarn('BD splash check err ' + ((e && e.message) || e));
      }
      this.splash = true;
      logWarn('BD splash show');
    },
    finishSplash: function () {
      this.splash = false;
      try {
        mkdirp(SPLASH_DIR);
        writeTextAtomic(SPLASH_FILE, SPLASH_VER);
      } catch (e) {
        logWarn('BD splash mark err ' + ((e && e.message) || e));
      }
      logWarn('BD splash done');
    },
    openQr: async function () {
      this.animIn('qr');
      const self = this;
      this.qrOpen = true;
      this.qrImg = '';
      this.qrSegs = [];
      this.qrMsg = '正在生成二维码…';
      logWarn('BD qr open');
      await this.startQr();
    },
    closeQr: function () {
      this.qrOpen = false;
      if (this.qrTimer) {
        clearTimeout(this.qrTimer);
        this.qrTimer = null;
      }
      this.qrCode = '';
      logWarn('BD qr close');
    },
    startQr: async function () {
      const self = this;
      const g = await generateQr();
      logWarn('BD qr gen ok=' + g.ok + ' ms=' + (g.ms || 0) + ' err=' + (g.message || ''));
      if (!this.qrOpen) return;
      if (!g.ok) {
        this.qrMsg = g.message || '生成失败，请重试';
        return;
      }
      this.qrCode = g.authCode;
      let qr = null;
      try {
        qr = encodeQr(g.url);
      } catch (e1) {
        logWarn('BD qr encode throw ' + ((e1 && e1.message) || e1));
      }
      if (!qr || !qr.ok) {
        this.qrMsg = '二维码编码失败，请关闭重试';
        logWarn('BD qr encode fail url.len=' + String(g.url || '').length);
        return;
      }
      // 用 div 点阵画二维码：设备上 <image> 读不到 /userdisk 下的 png（文件在、图片不显示），
      // 而 Weex 的绝对定位盒模型是可靠的。45 阶 QR 的暗段 run 约 400~600 个，渲染没问题。
      const cellPx = 3;
      const quiet = 2;
      const nQr = qr.grid.length;
      const pxQr = (nQr + quiet * 2) * cellPx;
      const segs = [];
      for (let yy = 0; yy < nQr; yy++) {
        let xx = 0;
        while (xx < nQr) {
          if (!qr.grid[yy][xx]) {
            xx++;
            continue;
          }
          let len = 1;
          while (xx + len < nQr && qr.grid[yy][xx + len]) len++;
          segs.push({
            left: (xx + quiet) * cellPx,
            top: (yy + quiet) * cellPx,
            width: len * cellPx,
            height: cellPx,
            backgroundColor: '#000000'
          });
          xx += len;
        }
      }
      this.qrSegs = segs;
      this.qrCanvasStyle = { width: pxQr, height: pxQr };
      this.qrImg = 'div';
      this.qrMsg = '等待扫码…';
      logWarn('BD qr draw n=' + nQr + ' px=' + pxQr + ' segs=' + segs.length);
      this.pollQrOnce(0);
    },
    pollQrOnce: function (round) {
      const self = this;
      if (!this.qrOpen || !this.qrCode) return;
      if (round > 85) {
        this.qrMsg = '二维码已过期，请关闭后重试';
        return;
      }
      const code = this.qrCode;
      this.qrTimer = setTimeout(async function () {
        if (!self.qrOpen || self.qrCode !== code) return;
        const r = await pollQr(code);
        if (!self.qrOpen) return;
        logWarn('BD qr poll round=' + round + ' state=' + r.state);
        if (r.state === 'ok') {
          const st = await applyLogin(r.cookies, { mid: r.mid });
          self.applySession();
          if (!sessionState().uname) {
            const nav = await getClient().request('/x/web-interface/nav', null, { acceptCodes: [-101] });
            if (nav && nav.ok && nav.data) {
              applyLogin(r.cookies, { mid: nav.data.mid, uname: nav.data.uname, face: nav.data.face });
              self.applySession();
            }
          }
          self.qrMsg = '登录成功：' + (sessionState().uname || sessionState().mid);
          self.say('登录成功');
          logWarn('BD qr success uname=' + sessionState().uname + ' mid=' + sessionState().mid);
          setTimeout(function () {
            self.closeQr();
          }, 1200);
          return;
        }
        if (r.state === 'scanned') self.qrMsg = '已扫码，请在手机上确认';
        else if (r.state === 'expired') {
          self.qrMsg = '二维码已失效，请重新生成';
          return;
        } else if (r.state === 'error') self.qrMsg = r.message || '轮询失败，重试中…';
        else self.qrMsg = '等待扫码…';
        self.pollQrOnce(round + 1);
      }, 2000);
      if (round === 0) logWarn('BD qr poll start');
    },
    doReloadLoli: function () {
      const r = reopenLoli();
      logWarn('BD loli manual reopen ok=' + r.ok);
      this.say('正在重启 LoliMedia（约 ' + LOLI_REOPEN_DELAY_S + ' 秒后自动打开）');
    },
    doLogout: async function () {
      await sessionLogout();
      this.applySession();
      this.list = [];
      this.mineItems = [];
      this.say(sessionState().isLogin ? '已退出，当前仍借用 LoliMedia 登录态' : '已退出登录');
      logWarn('BD logout done isLogin=' + sessionState().isLogin + ' src=' + sessionState().source);
    },
    currentPage: function () {
      const pages = this.detail.pages || [];
      for (let i = 0; i < pages.length; i++) {
        if (pages[i].cid === this.curCid) return pages[i];
      }
      return pages[0] || { page: 1, title: this.detail.title, cid: this.detail.cid };
    },
    startDl: async function (target) {
      if (this.busy) {
        this.say('已有下载在进行');
        return;
      }
      const p = this.currentPage();
      const t = newTask({
        bvid: this.detail.bvid,
        cid: this.curCid || this.detail.cid,
        page: p.page,
        title: this.detail.title,
        pageTitle: p.title,
        owner: this.detail.ownerName,
        ownerMid: this.detail.ownerMid,
        cover: this.detail.cover,
        duration: this.detail.duration,
        play: this.detail.play || 0,
        danmaku: this.detail.danmaku || 0,
        qn: this.qn,
        target: target
      });
      this.dlId = t.id;
      this.busy = true;
      this.dlShown = 0;
      this.setDl({ phase: 'start', progress: 0.01, message: '开始…', target: target, doneBytes: 0, totalBytes: 0, speed: 0 });
      const self = this;
      const done = await runTask(t, function (s) {
        self.setDl({
          phase: s.phase,
          progress: s.progress,
          message: s.message,
          target: target,
          doneBytes: s.doneBytes || 0,
          totalBytes: s.totalBytes || 0,
          speed: s.speed || 0
        });
      });
      this.busy = false;
      if (done && done.phase === 'done') {
        this.dlDone = true;
        this.setDl({ phase: 'done', progress: 1, target: target, message: done.message || '下载完成', doneBytes: t.doneBytes || 0, totalBytes: t.totalBytes || 0, speed: 0 });
        this.say(done.message || '下载完成');
      } else {
        this.setDl({ phase: (done && done.phase) || 'error', progress: Number(t.progress) || 0, target: target, message: (done && done.message) || '下载失败', doneBytes: t.doneBytes || 0, totalBytes: t.totalBytes || 0, speed: 0 });
        this.say((done && done.message) || '下载失败');
      }
    },
    // 2026-11-29：一键下载全部分P；进度条显示「已完成 i / N」的聚合进度
    startDlAll: async function (target) {
      if (this.busy) {
        this.say('已有下载在进行');
        return;
      }
      const pages = (this.detail.pages || []).slice();
      if (!pages.length) {
        this.say('没有分P');
        return;
      }
      this.busy = true;
      this.dlAll = true;
      this.dlAllTotal = pages.length;
      this.dlDone = false;
      this.dlJustDone = false;
      this.dlShown = 0;
      this.setDl({ phase: 'start', progress: 0.01, message: '开始批量下载 0/' + pages.length, target: target, doneBytes: 0, totalBytes: 0, speed: 0 });
      const self = this;
      let okCount = 0;
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        const t = newTask({
          bvid: this.detail.bvid,
          cid: p.cid,
          page: p.page,
          title: this.detail.title,
          pageTitle: p.title,
          owner: this.detail.ownerName,
          ownerMid: this.detail.ownerMid,
          cover: this.detail.cover,
          duration: p.duration || this.detail.duration,
          play: this.detail.play || 0,
          danmaku: this.detail.danmaku || 0,
          qn: this.qn,
          target: target
        });
        this.dlId = t.id;
        logWarn('BD all ' + (i + 1) + '/' + pages.length + ' cid=' + p.cid);
        const done = await runTask(t, function (s) {
          const base = i / pages.length;
          self.setDl({
            phase: s.phase,
            progress: base + (Number(s.progress) || 0) / pages.length,
            message: (i + 1) + '/' + pages.length + ' ' + (s.message || ''),
            target: target,
            doneBytes: s.doneBytes || 0,
            totalBytes: s.totalBytes || 0,
            speed: s.speed || 0
          });
        });
        if (done && done.phase === 'done') okCount += 1;
      }
      this.busy = false;
      this.dlAll = false;
      this.dlDone = okCount > 0;
      this.dlJustDone = target === 'loli' && okCount > 0;
      this.setDl({ phase: 'done', progress: 1, message: '已完成 ' + okCount + '/' + pages.length, target: target, doneBytes: 0, totalBytes: 0, speed: 0 });
      this.say('批量完成 ' + okCount + '/' + pages.length);
      logWarn('BD all done ' + okCount + '/' + pages.length + ' target=' + target);
    },
    syncDl: function () {
      if (!this.dlId) return;
      const t = getTask(this.dlId);
      if (t) {
        this.setDl({
          phase: t.phase,
          progress: t.progress,
          message: t.message,
          target: t.target,
          doneBytes: t.doneBytes || 0,
          totalBytes: t.totalBytes || 0,
          speed: t.speed || 0
        });
        if (t.phase === 'done') {
          if (!this.dlDone) {
            this.dlDone = true;
            this.dlJustDone = true;
            logWarn('BD dl done target=' + t.target + ' justDone=1');
          }
        }
      }
    },
    openLoli: function () {
      // 刚下载进 LoliMedia 时它自己的页面是缓存的（同一宿主进程，读不到新索引），
      // 只有重启宿主才能让它重读；这条命令是后台分离进程，会连我们一起退出。
      if (this.dlJustDone && this.dl && this.dl.target === 'loli') {
        const r = reopenLoli();
        logWarn('BD loli reopen ok=' + r.ok + ' delay=' + LOLI_REOPEN_DELAY_S + 's');
        this.say('正在重启 LoliMedia（约 ' + LOLI_REOPEN_DELAY_S + ' 秒后自动打开）');
        return;
      }
      // 普通跳转走框架导航器：execShell 里调 miniapp_cli 会和框架互相等死（实测卡住）
      const nav = (typeof $falcon !== 'undefined' && $falcon && ($falcon.__NAVIGATOR || $falcon)) || null;
      if (!nav || typeof nav.navToApp !== 'function') {
        logWarn('BD loli navToApp missing');
        this.say('请从桌面进入 LoliMedia');
        return;
      }
      let ok = false;
      let err = '';
      try {
        nav.navToApp(LOLI_APPID, LOLI_PAGE);
        ok = true;
      } catch (e) {
        err = (e && e.message) || String(e);
        try {
          nav.navToApp({ appid: LOLI_APPID, page: LOLI_PAGE });
          ok = true;
          err = '';
        } catch (e2) {
          err = err + ' | ' + ((e2 && e2.message) || String(e2));
        }
      }
      logWarn('BD loli navToApp ok=' + ok + (err ? ' err=' + err : ''));
      this.say(ok ? '正在打开 LoliMedia…' : '请从桌面进入 LoliMedia');
    },
    openLoliDir: function () {
      this.say('下载目录：/userdisk/Favorite/bili');
    }
  }
};
</script>

<style scoped>
.app {
  flex-direction: row;
  width: 100vw;
  height: 100vh;
  background-color: #000000;
}

.nav {
  width: 8vw;
  height: 100vh;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding-top: 4vh;
  padding-bottom: 4vh;
  background-color: #000000;
}

.navBtn {
  width: 6.2vw;
  height: 6.2vw;
  border-radius: 1.55vw;
  justify-content: center;
  align-items: center;
}

.navBtnOn {
  background-color: #FB7299;
}

.navBtnOff {
  background-color: #26282E;
}

.navIco {
  width: 2.95vw;
  height: 2.95vw;
}

.main {
  width: 92vw;
  height: 100vh;
  flex-direction: column;
  background-color: #000000;
}

.top {
  height: 22vh;
  flex-direction: row;
  align-items: center;
  padding-left: 1.2vw;
  padding-right: 1.2vw;
  background-color: #000000;
}

.body {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
  flex-direction: column;
  padding-left: 1.2vw;
  padding-right: 1.2vw;
}

.wordmark {
  width: 9.6vw;
  height: 4.5vw;
}

.brand {
  font-size: 2.9vw;
  font-weight: 600;
  color: #FFFFFF;
  margin-left: 1vw;
  margin-right: 2.2vw;
}

.grow {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
}

.tab {
  flex-direction: column;
  justify-content: center;
  align-items: center;
  margin-right: 1.8vw;
}

.tabTxt {
  font-size: 2.2vw;
  color: #9AA0A8;
}

.tabTxtOn {
  color: #FB7299;
}

.tabLine {
  width: 3.2vw;
  height: 0.9vh;
  border-radius: 0.45vh;
  margin-top: 0.7vh;
}

.tabLineOn {
  background-color: #FB7299;
}

.tabLineOff {
  background-color: #000000;
}

.ibtn {
  width: 6vw;
  height: 100%;
  justify-content: center;
  align-items: center;
}

.ibtnIco {
  width: 3.4vw;
  height: 3.4vw;
}

.avatar {
  width: 4.6vw;
  height: 4.6vw;
  border-radius: 2.3vw;
}

.pbar {
  height: 15vh;
  flex-direction: row;
  align-items: center;
  justify-content: center;
}

.pgbtn {
  width: 11vw;
  height: 14vh;
  border-radius: 1.2vw;
  background-color: #26282E;
  justify-content: center;
  align-items: center;
}

.pgTxt {
  font-size: 1.85vw;
  color: #FFFFFF;
}

.pgInfo {
  width: 12vw;
  font-size: 1.8vw;
  color: #9AA0A8;
  text-align: center;
}

.sbox {
  width: 36vw;
  height: 16vh;
  background-color: #1C1E22;
  border-radius: 1.2vw;
  justify-content: center;
  padding-left: 1.4vw;
}

.sboxTxt {
  font-size: 1.9vw;
  color: #8A929E;
}

.sbtn {
  width: 8.6vw;
  height: 16vh;
  background-color: #FB7299;
  border-radius: 1.2vw;
  justify-content: center;
  align-items: center;
  margin-left: 1vw;
}

.sbtnTxt {
  font-size: 2vw;
  color: #FFFFFF;
}

.sbtn2 {
  width: 8.6vw;
  height: 16vh;
  background-color: #26282E;
  border-radius: 1.2vw;
  justify-content: center;
  align-items: center;
  margin-left: 1vw;
}

.sbtn2Txt {
  font-size: 1.9vw;
  color: #E9ECF0;
}

.chip {
  height: 14vh;
  background-color: #1C1E22;
  border-radius: 1.2vw;
  justify-content: center;
  align-items: center;
  padding-left: 1.3vw;
  padding-right: 1.3vw;
  margin-left: 1vw;
}

.chipOn {
  background-color: #FB7299;
}

.chipTxt {
  font-size: 1.85vw;
  color: #9AA0A8;
}

.chipTxtOn {
  color: #FFFFFF;
}

.aname {
  font-size: 2.3vw;
  color: #FFFFFF;
  margin-left: 1vw;
  margin-right: 1.4vw;
}

.astat {
  font-size: 1.8vw;
  color: #9AA0A8;
  margin-right: 1.4vw;
}

.astat2 {
  font-size: 1.75vw;
  color: #9AA0A8;
}

.offtag {
  font-size: 1.7vw;
  color: #FFB74D;
  border-width: 1px;
  border-style: solid;
  border-color: #4A3B22;
  border-radius: 1vw;
  padding-left: 0.7vw;
  padding-right: 0.7vw;
  padding-top: 0.3vh;
  padding-bottom: 0.3vh;
  margin-right: 1vw;
}

.hwrap {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
  flex-direction: column;
  justify-content: flex-start;
}

.hrow {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
  flex-direction: row;
}

.hinner {
  flex-direction: row;
  align-items: flex-start;
  padding-left: 1.2vw;
  padding-right: 1.2vw;
}

.vcard {
  width: 26vw;
  margin-right: 1.6vw;
  flex-direction: column;
}

.vcover {
  width: 26vw;
  height: 14.63vw;
  border-radius: 1.4vw;
  background-color: #1C1E22;
}

.vtitle {
  font-size: 1.6vw;
  color: #E9ECF0;
  lines: 2;
  text-overflow: ellipsis;
  margin-top: 0.9vh;
}

.vmeta {
  font-size: 1.4vw;
  color: #8A929E;
  lines: 1;
  text-overflow: ellipsis;
  margin-top: 0.4vh;
}

.morecard {
  width: 26vw;
  height: 14.63vw;
  border-radius: 1.4vw;
  background-color: #17191D;
  border-width: 1px;
  border-style: solid;
  border-color: #2A2F38;
  justify-content: center;
  align-items: center;
  flex-direction: column;
}

.moreCircle {
  width: 6.2vw;
  height: 6.2vw;
  border-radius: 3.1vw;
  background-color: #FB7299;
  justify-content: center;
  align-items: center;
  margin-bottom: 1.4vh;
}

.morePlus {
  font-size: 4vw;
  color: #FFFFFF;
}

.moreTxt {
  font-size: 1.7vw;
  color: #C9CED6;
}

.emptyTxt {
  font-size: 1.9vw;
  color: #8A929E;
  margin-top: 2vh;
  margin-left: 1vw;
}

.histWrap {
  flex-direction: column;
  width: 100vw;
  padding-top: 1.4vh;
  padding-left: 1.6vw;
  padding-right: 1.6vw;
}

.histHead {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  margin-bottom: 0.9vh;
}

.histLabel {
  font-size: 1.9vw;
  color: #8A929E;
}

.histClear {
  height: 12vh;
  padding-left: 1.4vw;
  padding-right: 1.4vw;
  justify-content: center;
  align-items: center;
  border-radius: 1.2vw;
  background-color: #1C1E22;
}

.histClearTxt {
  font-size: 1.7vw;
  color: #C9CED6;
}

.histRow {
  height: 12vh;
  flex-direction: row;
  align-items: center;
  border-bottom-width: 1px;
  border-bottom-style: solid;
  border-bottom-color: #1E2024;
}

.histTxt {
  font-size: 1.9vw;
  color: #E9ECF0;
}

.vcardAuthor {
  align-items: center;
}

.vtCenter {
  text-align: center;
}

.acard {
  width: 16vw;
  margin-right: 1.6vw;
  flex-direction: column;
  align-items: center;
}

.acover {
  width: 15vw;
  height: 15vw;
  border-radius: 7.5vw;
  background-color: #1C1E22;
}

.swrap {
  flex-direction: column;
  padding-top: 1vh;
}

.srow {
  flex-direction: row;
  align-items: center;
  height: 9vh;
}

.slabel {
  width: 15vw;
  font-size: 1.9vw;
  color: #E9ECF0;
}

.stxt {
  font-size: 1.7vw;
  color: #8A929E;
  margin-right: 1.6vw;
}

.detail {
  flex-direction: row;
  width: 100%;
  height: 100%;
}

.dabs {
  position: absolute;
  left: 0;
  top: 0;
  width: 100vw;
  height: 100vh;
  background-color: #000000;
}

.mainFull {
  width: 100vw;
}

.bodyFull {
  padding-left: 0;
  padding-right: 0;
}

.dleft {
  width: 42vw;
  height: 100%;
}

.dcover {
  width: 42vw;
  height: 100vh;
  background-color: #14161A;
}

.dctr {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  flex-direction: column;
  justify-content: center;
  align-items: center;
}

.dbtnMain {
  width: 32vw;
  height: 15vh;
  border-radius: 7.5vh;
  background-color: #FB7299;
  justify-content: center;
  align-items: center;
  margin-bottom: 3.2vh;
}

.dbtnMainTxt {
  font-size: 2.1vw;
  font-weight: 600;
  color: #FFFFFF;
}

.dbtnSub {
  width: 32vw;
  height: 15vh;
  border-radius: 7.5vh;
  background-color: #26282E;
  border-width: 1px;
  border-style: solid;
  border-color: #FB7299;
  justify-content: center;
  align-items: center;
  margin-bottom: 3.2vh;
}

.dbtnSubTxt {
  font-size: 2.05vw;
  color: #FFD9E2;
}

.dbtnReload {
  width: 32vw;
  height: 13vh;
  border-radius: 6.5vh;
  background-color: #2E2230;
  border-width: 1px;
  border-style: solid;
  border-color: #8A5A6E;
  justify-content: center;
  align-items: center;
  margin-bottom: 1.6vh;
}

.dbtnReloadTxt {
  font-size: 1.9vw;
  color: #FFD9E2;
}

.dbtnHint {
  width: 34vw;
  font-size: 1.45vw;
  line-height: 6.8vh;
  color: #9AA0A8;
  text-align: center;
  margin-bottom: 1.2vh;
}

.dprog {
  flex-direction: column;
  align-items: center;
  margin-top: 0.6vh;
}

.dprogTrack {
  width: 32vw;
  height: 3vh;
  background-color: #2A2F38;
  border-radius: 1.5vh;
}

.dprogFill {
  height: 3vh;
  background-color: #FB7299;
  border-radius: 1.5vh;
}

.dprogTxt {
  font-size: 1.8vw;
  color: #FFFFFF;
  margin-top: 0.9vh;
}

.dprogMeta {
  flex-direction: row;
  align-items: center;
  justify-content: center;
  width: 32vw;
  margin-top: 0.6vh;
}

.dprogNum {
  font-size: 1.55vw;
  color: #C9CFD8;
  margin-left: 0.7vw;
}

.dprogSpeed {
  font-size: 1.6vw;
  color: #FB7299;
  margin-top: 0.4vh;
}

.dright {
  width: 58vw;
  height: 100%;
  flex-direction: column;
  padding-top: 1vh;
}

.dhead {
  height: 18vh;
  flex-direction: row;
  align-items: center;
  margin-left: 1.4vw;
  margin-right: 1.2vw;
}

.dface {
  width: 4.6vw;
  height: 4.6vw;
  border-radius: 2.3vw;
  margin-right: 1vw;
  background-color: #1C1E22;
}

.dheadTxt {
  flex-direction: column;
}

.dname {
  font-size: 2.2vw;
  color: #FFFFFF;
}

.dmeta {
  font-size: 1.75vw;
  color: #8A929E;
  margin-top: 0.4vh;
}

.dback {
  width: 4.4vw;
  height: 4.4vw;
  border-radius: 2.2vw;
  background-color: #26282E;
  justify-content: center;
  align-items: center;
}

.dbackIco {
  width: 2.3vw;
  height: 2.3vw;
}

.dcmtBtn {
  height: 13vh;
  padding-left: 1.6vw;
  padding-right: 1.6vw;
  border-radius: 6.5vh;
  background-color: #26282E;
  justify-content: center;
  align-items: center;
  margin-right: 1vw;
}

.dcmtBtnTxt {
  font-size: 1.85vw;
  color: #FFFFFF;
}

.cmtWrap {
  position: absolute;
  left: 46vw;
  top: 0;
  right: 0;
  bottom: 0;
  background-color: #0F1114;
  border-left-width: 1px;
  border-left-style: solid;
  border-left-color: #2A2F38;
  flex-direction: column;
  padding-top: 1vh;
  padding-left: 1.4vw;
  padding-right: 1.4vw;
}

.cmtHead {
  height: 19vh;
  flex-direction: row;
  align-items: center;
}

.cmtHeadTxt {
  font-size: 2vw;
  font-weight: 600;
  color: #FB7299;
}

.cmtBody {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
}

.cmtBodyInner {
  flex-direction: column;
  padding-bottom: 2vh;
}

.dtitle {
  font-size: 2vw;
  color: #FFFFFF;
  lines: 3;
  text-overflow: ellipsis;
  margin-top: 0.6vh;
  margin-left: 1.4vw;
  margin-right: 1.2vw;
}

.dbody {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
  margin-top: 0.8vh;
  margin-left: 1.4vw;
  margin-right: 1.2vw;
}

.dbodyInner {
  flex-direction: column;
  padding-bottom: 2vh;
}

.seclabel {
  font-size: 1.95vw;
  font-weight: 600;
  color: #FB7299;
  margin-top: 1.8vh;
  margin-bottom: 1vh;
}

.ddesc {
  font-size: 1.95vw;
  color: #C8CDD4;
  line-height: 9.4vh;
}

.pitem {
  height: 20vh;
  justify-content: center;
  background-color: #17191E;
  border-radius: 1vw;
  margin-bottom: 1vh;
  padding-left: 1.6vw;
  padding-right: 1.6vw;
}

.pitemTxt {
  font-size: 1.9vw;
  color: #C8CDD4;
  lines: 2;
}

.pitemOn {
  color: #FB7299;
}

.relitem {
  flex-direction: row;
  align-items: flex-start;
  margin-bottom: 3.2vh;
}

.relcover {
  width: 13vw;
  height: 7.31vw;
  border-radius: 0.9vw;
  background-color: #1C1E22;
}

.relbody {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
  flex-direction: column;
  margin-left: 1.2vw;
}

.reltitle {
  font-size: 1.9vw;
  color: #E9ECF0;
  lines: 2;
  text-overflow: ellipsis;
}

.relup {
  font-size: 1.55vw;
  color: #8A929E;
  margin-top: 0.5vh;
}

.cmt {
  flex-direction: column;
  margin-bottom: 1.6vh;
}

.cmtName {
  font-size: 1.85vw;
  color: #FB7299;
}

.cmtTxt {
  font-size: 1.9vw;
  color: #D3D8DE;
  line-height: 9.4vh;
}

.favbar {
  height: 8vh;
  flex-direction: row;
}

.favrow {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
}

.favinner {
  flex-direction: row;
  align-items: center;
  padding-left: 0.4vw;
  padding-right: 0.4vw;
}

.favChip {
  margin-right: 0.9vw;
}

.qrWrap {
  position: absolute;
  left: 0;
  top: 0;
  width: 100vw;
  height: 100vh;
  background-color: rgba(0, 0, 0, 0.9);
  align-items: center;
  justify-content: center;
}

.qrCard {
  flex-direction: column;
  align-items: center;
  background-color: #14161A;
  border-radius: 1.6vw;
  padding-top: 1.4vh;
  padding-bottom: 1.4vh;
  padding-left: 1.8vw;
  padding-right: 1.8vw;
  border-width: 1px;
  border-color: #2A2F38;
}

.qrHead {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  width: 17vw;
}

.qrTitle {
  font-size: 1.9vw;
  color: #F1F2F4;
}

.qrCanvas {
  background-color: #FFFFFF;
  margin-top: 1.2vh;
  margin-bottom: 1.2vh;
  position: relative;
}

.qrSeg {
  position: absolute;
}

.sp {
  position: absolute;
  left: 0;
  top: 0;
  width: 100vw;
  height: 100vh;
  background-color: #0A0A0C;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.spWm {
  width: 11.5vw;
  height: 5.39vw;
  flex-grow: 0;
  flex-shrink: 0;
  flex-basis: auto;
  margin-bottom: 1.6vh;
}

.spTitle {
  font-size: 2.1vw;
  color: #F1F2F4;
  margin-bottom: 2vh;
}

.spRow {
  flex-direction: row;
  align-items: center;
  margin-bottom: 1.4vh;
}

.spDot {
  width: 3.4vw;
  height: 3.4vw;
  border-radius: 1.7vw;
  background-color: #FB7299;
  color: #FFFFFF;
  font-size: 1.6vw;
  text-align: center;
  line-height: 3.4vw;
  margin-right: 1.4vw;
}

.spNum {
  font-size: 1.55vw;
  color: #FB7299;
  margin-bottom: 1.4vh;
}

.spTxt {
  width: 74vw;
  font-size: 1.9vw;
  line-height: 9vh;
  color: #D7DBE1;
  text-align: center;
  margin-bottom: 3vh;
}

.spHint {
  font-size: 1.6vw;
  color: #8A929E;
  margin-top: 0.6vh;
  margin-bottom: 2vh;
}

.spBtn {
  width: 30vw;
  height: 15vh;
  border-radius: 7.5vh;
  background-color: #FB7299;
  justify-content: center;
  align-items: center;
}

.spBtnTxt {
  font-size: 2.1vw;
  color: #FFFFFF;
}

.qrImg {
  margin-top: 0.8vh;
  background-color: #FFFFFF;
}

.qrMsg {
  font-size: 1.6vw;
  color: #FB7299;
  margin-top: 0.8vh;
}

.qrHint {
  font-size: 1.35vw;
  color: #9AA0A8;
  margin-top: 0.4vh;
}

/* 原生能力缺失时的兜底页：白屏是最难排查的形态，宁可给一句明确的说明 */
.nativeFail {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: #101010;
  z-index: 999;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
.nfTitle {
  font-size: 2.2vw;
  color: #FF6699;
  margin-bottom: 1.4vh;
}
.nfBody {
  font-size: 1.5vw;
  color: #CCCCCC;
  text-align: center;
  line-height: 2.4vh;
}
.toast {
  position: absolute;
  bottom: 3vh;
  left: 36vw;
  font-size: 1.7vw;
  color: #FFFFFF;
  background-color: #333333;
  border-radius: 1vw;
  padding-top: 0.6vh;
  padding-bottom: 0.6vh;
  padding-left: 1vw;
  padding-right: 1vw;
}

/* ===== 2026-11-29 构建 A 追加 ===== */
.pallRow{flex-direction:row;align-items:center;margin-top:1.4vh;}
.pallBtn{height:9vh;border-radius:4.5vh;background:#26282E;border-width:1px;border-style:solid;border-color:#3A3F48;justify-content:center;align-items:center;margin-right:1.6vw;padding-left:2vw;padding-right:2vw;}
.pallTxt{font-size:1.7vw;color:#E9ECF0;}
.dbtnTip{width:34vw;font-size:1.4vw;line-height:6.4vh;color:#9AA0A8;text-align:center;}
.ssec{font-size:1.6vw;color:#FB7299;margin-top:2.2vh;margin-bottom:0.8vh;margin-left:1.2vw;}
.scard{background-color:#15171C;border-radius:1.6vw;padding:1.2vw;margin-bottom:1vh;}
.srow2{flex-direction:row;align-items:center;min-height:11vh;padding-top:0.6vh;padding-bottom:0.6vh;}
.slabel2{font-size:1.9vw;color:#E9ECF0;width:18vw;}
.sval{font-size:1.7vw;color:#9AA0A8;}
.shint{font-size:1.45vw;line-height:6.4vh;color:#7C838C;margin-top:0.4vh;}
.chip2{height:8.6vh;border-radius:4.3vh;background-color:#26282E;justify-content:center;align-items:center;padding-left:2vw;padding-right:2vw;margin-left:1vw;}
.chip2On{background-color:#FB7299;}
.chip2Txt{font-size:1.7vw;color:#C9CED6;}
.chip2TxtOn{color:#FFFFFF;}
.sbtn3{height:8.6vh;border-radius:4.3vh;background-color:#26282E;justify-content:center;align-items:center;padding-left:2.4vw;padding-right:2.4vw;margin-left:1vw;}
.sbtn3Txt{font-size:1.7vw;color:#E9ECF0;}
.sinner{width:92vw;padding-bottom:2vh;}
.sfoot{height:3vh;}
.spTxt2{width:80vw;font-size:1.85vw;line-height:8.4vh;color:#D7DBE1;text-align:center;margin-top:1vh;}
.spNote{width:80vw;font-size:1.6vw;line-height:7.4vh;color:#8A929E;text-align:center;margin-top:1.2vh;}

/* 2026-11-29 Build B：四个列表常驻，滚动位置互不影响 */
.rows{flex-grow:1;flex-shrink:1;flex-basis:0px;position:relative;width:100%;}
.hwAbs{position:absolute;left:0;top:0;width:100%;height:100%;}
.hwOn{top:0;}
.hwOff{top:200vh;}
/* 详情页间距放松（原来过于紧凑） */
.seclabel{margin-top:1.6vh;margin-bottom:0.8vh;}
.ddesc{line-height:9.4vh;}
.pitem{height:13vh;margin-bottom:0.6vh;}
.relitem{margin-bottom:3vh;}
.cmtTxt{line-height:8.6vh;}
.dbody{padding-top:0.6vh;}

/* 2026-11-29 设置页两列布局 */
.swrap{flex-grow:1;flex-shrink:1;flex-basis:0px;}
.scols{flex-direction:row;width:100%;padding-left:1.2vw;padding-right:1.2vw;padding-top:1vh;}
.scol{flex-grow:1;flex-shrink:1;flex-basis:0px;margin-right:1.6vw;}
.ssec{font-size:1.5vw;color:#FB7299;margin-top:1vh;margin-bottom:0.5vh;}
.scard{background-color:#15171C;border-radius:1.4vw;padding:0.8vw 1.2vw;margin-bottom:0.8vh;}
.srow2{flex-direction:row;align-items:center;height:9.4vh;}
.slabel2{font-size:1.75vw;color:#E9ECF0;width:15vw;flex-shrink:0;}
.sval{font-size:1.6vw;color:#9AA0A8;flex-shrink:1;}
.sval2{font-size:1.5vw;color:#6E7580;}
.shint{font-size:1.4vw;color:#7C838C;line-height:6vh;}
.chip2{height:8vh;border-radius:4vh;background-color:#26282E;justify-content:center;align-items:center;padding-left:1.6vw;padding-right:1.6vw;margin-left:0.8vw;flex-shrink:0;}
.chip2On{background-color:#FB7299;}
.chip2Txt{font-size:1.6vw;color:#C9CED6;}
.chip2TxtOn{color:#FFFFFF;}
.sbtn3{height:8vh;border-radius:4vh;background-color:#26282E;justify-content:center;align-items:center;padding-left:2vw;padding-right:2vw;margin-left:0.8vw;flex-shrink:0;}
.sbtn3Txt{font-size:1.6vw;color:#E9ECF0;}

/* 2026-11-29 修正：设置模式收起列表容器 */
.rowsOff{flex-grow:0;flex-shrink:0;flex-basis:auto;height:0px;}
/* 启动页排版放松 */
.spWm{width:10.5vw;height:4.92vw;flex-shrink:0;margin-bottom:1.2vh;}
.spTitle{font-size:2.05vw;margin-bottom:1.8vh;}
.spTxt2{width:82vw;font-size:1.85vw;line-height:9.6vh;color:#D7DBE1;text-align:center;margin-top:0.6vh;}
.spNote2{width:82vw;font-size:1.75vw;line-height:8.6vh;color:#C9CED6;text-align:center;margin-top:1.4vh;}
.spNote{width:82vw;font-size:1.55vw;line-height:7.4vh;color:#8A929E;text-align:center;margin-top:1.8vh;}
.spBtn{margin-top:2.2vh;}

/* 2026-11-29 修正 #14：去掉 scols 的二次横向 padding，两列用宽度分配 */
.scols{flex-direction:row;width:100%;padding-left:0;padding-right:0;padding-top:1vh;}
.scol{flex-grow:0;flex-shrink:0;flex-basis:auto;width:48.6vw;margin-right:0;}
.scolL{margin-right:1vw;}
.scolR{margin-right:0;}
/* 详情页：区块之间再松一点 */
.dbodyInner{padding-bottom:1.6vh;}
.dhead{height:20vh;}
.dtitle{margin-top:0.8vh;}
.relitem{margin-bottom:3.4vh;}
.pitem{margin-bottom:0.8vh;}
.scol{flex-grow:1;flex-shrink:1;flex-basis:0px;width:auto;margin-right:0;}
.scolL{margin-right:1vw;}
.scolR{margin-right:0;}
.dbtnTip{width:34vw;font-size:1.4vw;line-height:7.2vh;color:#9AA0A8;text-align:center;margin-top:1.2vh;}
.scolR{margin-right:1.6vw;}

/* 2026-12-05 运行日志浮层 */
.lgWrap{flex-direction:column;background-color:#0B0C0E;}
.lgHead{width:100vw;flex-direction:row;justify-content:space-between;align-items:center;height:11vh;padding-left:1.6vw;padding-right:1.2vw;border-bottom-width:1px;border-bottom-style:solid;border-bottom-color:#22252B;}
.lgBtns{flex-direction:row;align-items:center;flex-shrink:0;}
.lgTitle{font-size:2vw;color:#E9ECF0;font-weight:bold;}
.lgPath{font-size:1.4vw;color:#6E7580;margin-left:1.2vw;}
.lgBtn{height:7vh;border-radius:3.5vh;background-color:#26282E;justify-content:center;align-items:center;padding-left:1.1vw;padding-right:1.1vw;margin-left:0.7vw;flex-shrink:0;}
.lgBtnTxt{font-size:1.5vw;color:#E9ECF0;}
.lgScroll{flex-grow:1;width:100vw;}
.lgBody{width:100vw;padding-left:1.4vw;padding-right:1.4vw;padding-top:0.8vh;padding-bottom:1.6vh;}
.lgLine{width:97vw;font-size:1.4vw;color:#B9BFC8;line-height:6.8vh;}
.lgEmpty{font-size:1.6vw;color:#6E7580;line-height:8vh;}
/* 2026-12-05 设置页压紧，保证「诊断」整块进屏 */
.srow2{height:8.2vh;}
.ssec{margin-top:0.4vh;margin-bottom:0.3vh;}
.scard{margin-bottom:0.4vh;padding:0.5vw 1.2vw;}

/* 2026-12-05 设置页重排版：卡片式 + 统一行高 + 右侧对齐 */
.scols{flex-direction:row;width:100%;padding-top:0.4vh;padding-left:0;padding-right:0;}
.scol{flex-grow:1;flex-shrink:0;flex-basis:auto;width:48.2vw;margin-right:0;}
.scolL{margin-right:1vw;}
.scolR{margin-right:1.4vw;}
.scard{background-color:#15171A;border-radius:1.1vw;padding:0.4vw 1.2vw 0.6vw 1.2vw;margin-bottom:0.9vh;}
.scardT{font-size:1.5vw;color:#FB7299;line-height:3.4vh;}
.srow{flex-direction:row;align-items:center;height:7.2vh;border-top-width:1px;border-top-color:#22252A;}
.slabel{font-size:1.7vw;color:#C9CDD4;width:34%;}
.sval{font-size:1.7vw;color:#8A9099;}
.schips{flex-grow:1;flex-shrink:1;flex-basis:0px;flex-direction:row;justify-content:flex-end;align-items:center;}
.shint{font-size:1.35vw;color:#6B7078;line-height:3.2vh;}

/* 2026-12-05 设置页：单列全宽卡片 + 整页可滚动 */
.sscroll{flex-grow:1;flex-shrink:1;flex-basis:0px;width:100%;}
.scolFull{width:100%;padding-left:1.6vw;padding-right:1.6vw;padding-top:0.6vh;}
.scard{background-color:#15171A;border-radius:1.2vw;padding:0.6vw 1.8vw 0.6vw 1.8vw;margin-bottom:1vh;}
.scardT{font-size:1.55vw;color:#FB7299;line-height:4vh;}
.srow{flex-direction:row;align-items:center;height:7.6vh;border-top-width:1px;border-top-color:#22252A;}
.slabel{font-size:1.75vw;color:#C9CDD4;width:26%;}
.sval{font-size:1.7vw;color:#8A9099;flex-shrink:1;}
.schips{flex-grow:1;flex-shrink:1;flex-basis:0px;flex-direction:row;justify-content:flex-end;align-items:center;}
.shint{font-size:1.4vw;color:#6B7078;line-height:3.6vh;}

/* 2026-12-05 设置页行高修正（vw 基准，避免文字被切/重叠） */
.scardT{font-size:1.55vw;line-height:2vw;height:2vw;color:#FB7299;}
.srow{height:2.45vw;border-top-width:1px;border-top-color:#22252A;}
.shint{font-size:1.4vw;line-height:1.85vw;}
.scard{padding:0.5vw 1.8vw 0.7vw 1.8vw;margin-bottom:0.8vh;}

/* 2026-12-05 评论图片 + 放大浮层 */
.cmtPics{flex-direction:row;flex-wrap:wrap;margin-top:0.8vh;}
.cmtPic{border-radius:1vw;margin-right:1vw;margin-bottom:0.8vh;}
.cmtMore{height:8vh;align-items:center;justify-content:center;margin-top:1vh;}
.cmtMoreTxt{font-size:1.7vw;color:#FB7299;}

.srchBadge {
  flex-direction: row;
  align-items: center;
  height: 6vh;
  padding-left: 1.4vw;
  padding-right: 1.4vw;
  margin-left: 1.2vw;
  margin-right: 1.2vw;
  margin-bottom: 0.6vh;
  background-color: #1A1D23;
  border-radius: 1.2vw;
}

.srchBadgeTxt {
  font-size: 1.6vw;
  color: #FB7299;
  margin-left: 1vw;
}

.srchBadgeBar {
  width: 14vw;
  height: 0.9vh;
  background-color: #2A2F38;
  border-radius: 0.5vh;
  margin-left: 1vw;
}

.srchBadgeFill {
  height: 0.9vh;
  background-color: #FB7299;
  border-radius: 0.5vh;
}
.zoomWrap{background-color:#000;align-items:center;justify-content:center;}
.zoomImg{width:100%;height:88%;}
.zoomHint{position:absolute;bottom:1.2vh;font-size:1.4vw;color:#7A8088;}
.cmtPic{width:11vw;height:11vw;border-radius:1vw;margin-right:1vw;margin-bottom:0.8vh;}
.zoomImg{width:84vw;height:72vh;}
.zoomWrap{background-color:#000;}
</style>
