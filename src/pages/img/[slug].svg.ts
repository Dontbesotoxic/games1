import { GAMES } from '../../data/games';
import { tileImageSvg } from '../../data/art';

export function getStaticPaths() {
  return GAMES.map((g) => ({ params: { slug: g.slug }, props: { game: g } }));
}

export function GET({ props }: any) {
  const g = props.game;
  const svg = tileImageSvg(g.art, g.bg1, g.bg2);
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}