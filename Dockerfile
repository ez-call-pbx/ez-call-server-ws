FROM node:20-alpine

LABEL description="Ez-Call Server (Web Socket)"
LABEL br.com.ezsoft.vendor="ez-call"
LABEL br.com.ezsoft.license="GPL"
LABEL br.com.ezsoft.version="2.0"

# Instala tzdata para configurar o timezone
RUN apk add --no-cache tzdata

# Define o timezone desejado (exemplo: America/Sao_Paulo)
ENV TZ=America/Sao_Paulo
ENV NODE_ENV=production


# Define o diretório de trabalho no container
WORKDIR /app
VOLUME /app
# Copia o package.json e o package-lock.json (se existir) para o diretório de trabalho
COPY package*.json ./

# RUN yarn install --frozen-lockfile
RUN npm install

# Copia o restante dos arquivos do projeto para o diretório de trabalho
COPY . .

EXPOSE 80
EXPOSE 443

# Comando para iniciar o aplicativo
CMD ["npm", "run", "start"]
