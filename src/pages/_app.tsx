import type { AppProps } from "next/app";
import Head from "next/head";
import { useRouter } from "next/router";

/** 管理画面は全体がダーク。ブラウザ既定の白い余白（body の margin・html の白背景）が外側に見えないようにする */
export default function App({ Component, pageProps }: AppProps) {
  const { pathname } = useRouter();
  const dark = ["/admin/login", "/admin/forgot", "/admin/reset"].includes(pathname);
  return (
    <>
      {dark && (
        <Head>
          <meta name="theme-color" content="#0d0d0f" />
          <meta name="color-scheme" content="dark" />
          <style>{`html,body{background:#0d0d0f;margin:0;max-width:100%;overflow-x:clip}`}</style>
        </Head>
      )}
      <Component {...pageProps} />
    </>
  );
}
