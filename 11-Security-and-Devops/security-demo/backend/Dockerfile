# Veilige Dockerfile voor de PetShelter-backend.
# Kleine base image met een vaste hoofdversie: minder pakketten = minder kwetsbaarheden.
FROM node:22-alpine

# Beveiligingsupdates van Alpine die nog niet in de base image zitten.
RUN apk upgrade --no-cache

ENV NODE_ENV=production
WORKDIR /app

# Eerst enkel package.json: zo blijft de npm-laag in de cache.
# Geen devDependencies in productie. Met een package-lock.json: npm ci --omit=dev
# Daarna npm zelf verwijderen: de app heeft enkel node nodig, en npm brengt tientallen kwetsbaarheden mee.
COPY package*.json ./
RUN npm install --omit=dev && npm cache clean --force \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

# --chown: de bestanden zijn van de gebruiker "node", niet van root.
COPY --chown=node:node . .

# Niet als root draaien. De gebruiker "node" (uid 1000) zit al in de officiële image.
USER node

EXPOSE 5000
CMD ["node", "server.js"]
