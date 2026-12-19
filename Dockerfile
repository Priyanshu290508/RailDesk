FROM gcc:14

WORKDIR /app
COPY . .

RUN gcc -std=c11 -O2 -Wall -Wextra tests.c -o /tmp/railtests \
    && /tmp/railtests \
    && rm -f /tmp/railtests \
    && gcc -std=c11 -O2 -Wall -Wextra server.c -o raildesk

EXPOSE 10000

CMD ["./raildesk"]
