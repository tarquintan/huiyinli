import { atom, type Atom } from "jotai";

// 同一个查询复用同一个 Atom，项目只传入固定的媒体查询字符串
const mediaQueryAtoms = new Map<string, Atom<boolean>>();

export function getMediaQueryAtom(query: string): Atom<boolean> {
  const cached = mediaQueryAtoms.get(query);

  if (cached) return cached;
  // 如果该媒体查询已经创建过，直接复用对应的 Atom

  const media = typeof window === "undefined" ? undefined : window.matchMedia?.(query);
  // 获取浏览器的媒体查询对象

  const matchesAtom = atom(media?.matches ?? false);
  // 创建一个布尔类型的 Atom，保存当前媒体查询的匹配结果

  matchesAtom.onMount = (setMatches) => {
    // 当这个 Atom 第一次被订阅时执行

    if (!media) return;
    // 没有浏览器媒体查询能力时使用默认值

    const update = () => setMatches(media.matches);
    // 将浏览器最新的媒体查询结果同步到 Atom

    media.addEventListener("change", update);
    // 监听媒体查询变化

    update();
    // 重新订阅时立即同步，避免使用之前缓存的旧状态

    return () => media.removeEventListener("change", update);
    // 最后一个订阅离开后清理事件监听
  };

  mediaQueryAtoms.set(query, matchesAtom);
  // 缓存创建好的 Atom，供其他组件复用

  return matchesAtom;
  // 对外提供只读的 Atom<boolean>
}
