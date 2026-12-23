# The Supermarket marketplace (بازار اینترنتی: shops, cart, orders and the customers' online receipts at /r/…),
# built from a checkout of github.com/AliTaheriMotlagh/supermarket (scripts/market-deploy.sh passes it as the
# build context). Node runs the TypeScript sources directly; only production dependencies are installed.
ARG NODE_IMAGE=node:24-bookworm-slim
FROM ${NODE_IMAGE}
ENV NODE_ENV=production \
    MARKET_PORT=3400 \
    MARKET_HOST=0.0.0.0
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
# The marketplace serves the Vazirmatn font from @fontsource-variable/vazirmatn, which supermarket lists as a
# dev dependency (the web app bundles it at build time): add just that package, at the version the lock file pins.
RUN v=$(node -p "require('./package-lock.json').packages['node_modules/@fontsource-variable/vazirmatn'].version") \
 && dir=node_modules/@fontsource-variable/vazirmatn \
 && if [ ! -d "$dir" ]; then mkdir -p "$dir" && tgz=$(npm pack "@fontsource-variable/vazirmatn@$v" --silent) \
      && tar -xzf "$tgz" -C "$dir" --strip-components=1 && rm -f "$tgz" && npm cache clean --force; fi \
 && test -f "$dir/files/vazirmatn-arabic-wght-normal.woff2"
COPY src/packages ./src/packages
COPY src/market ./src/market
# The seller's site (src/hub: credit by phone number and the download gate) runs from the same image, as its own
# service in compose.yml; it uses the marketplace's SMS sender.
COPY src/hub ./src/hub
ARG BUILD_SHA=dev
ENV BUILD_SHA=${BUILD_SHA}
USER node
EXPOSE 3400
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://127.0.0.1:3400/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
STOPSIGNAL SIGTERM
CMD ["node", "src/market/main.ts"]
