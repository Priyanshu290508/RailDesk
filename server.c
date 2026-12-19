#define _CRT_SECURE_NO_WARNINGS
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <limits.h>
#include <ctype.h>
#include <stdarg.h>
#include <time.h>
#include "platform.h"
#include "network.h"

static char session[65];
static time_t expires;
/* A complete network with all 63 stations and 128 trains fits in 128 KiB. */
typedef struct { char text[131072]; size_t used; int failed; } Json;
static void append(Json *out,const char *format,...){
    if(out->failed) return;
    size_t available=sizeof out->text-out->used;
    va_list ap;
    va_start(ap,format);
    int n=vsnprintf(out->text+out->used,available,format,ap);
    va_end(ap);
    if(n<0 || (size_t)n>=available) out->failed=1;
    else out->used+=(size_t)n;
}
static char *find_header(char *s,const char *key){
    for(;*s;s++){
        size_t i=0;
        while(key[i] && tolower((unsigned char)s[i])==tolower((unsigned char)key[i])) i++;
        if(!key[i]) return s;
    }
    return NULL;
}
static int send_all(SOCKET fd,const char *data,int len){
    while(len>0){
        int sent=(int)send(fd,data,len,0);
        if(sent<=0) return 0;
        data+=sent;
        len-=sent;
    }
    return 1;
}
static void reply(SOCKET fd,int status,const char *type,const char *body,const char *extra){
    char header[768];
    int len=(int)strlen(body);
    int n=snprintf(header,sizeof header,"HTTP/1.1 %d %s\r\nContent-Type: %s; charset=utf-8\r\n"
        "Connection: close\r\nCache-Control: no-store\r\n%sContent-Length: %d\r\n\r\n",
        status,status==200?"OK":"Error",type,extra,len);
    if(n>0 && n<(int)sizeof header && send_all(fd,header,n)) send_all(fd,body,len);
}
#define MESSAGE(status,msg) reply(fd,status,"text/plain",msg,"")
static void output_path(Json *out,int *path,int n){
    append(out,"[");
    for(int i=0;i<n;i++) append(out,"%s%d",i?",":"",path[i]);
    append(out,"]");
}
/* Only validated labels and numbers enter this JSON response. */
static void snapshot(Json *out){
    append(out,"{\"stations\":[");
    int comma=0;
    for(int i=1;i<N;i++) if(valid(i)){
        Station s=db.station[i];
        append(out,"%s[%d,\"%s\",\"%s\",%d,%d]",comma++?",":"",i,s.code,s.name,s.x,s.y);
    }
    append(out,"],\"tracks\":[");
    comma=0;
    for(int i=1;i<N;i++) for(int j=i+1;j<N;j++){
        Edge e=db.edge[i][j];
        if(e.km) append(out,"%s[%d,%d,%d,%d,%d]",comma++?",":"",i,j,e.km,e.minutes,e.closed);
    }
    append(out,"],\"trains\":[");
    comma=0;
    for(int i=0;i<T;i++){
        Train *t=&db.train[i];
        if(!t->number) continue;
        append(out,"%s[%d,\"%s\",%d,",comma++?",":"",t->number,t->name,t->departure);
        output_path(out,t->stop,t->count);
        append(out,"]");
    }
    append(out,"]}");
}
static void api(SOCKET fd,char *headers,char *body){
    char *p[8]={0};
    for(int i=0;i<8;i++){
        p[i]=body?body:"";
        if(body){
            body=strchr(body,'|');
            if(body) *body++=0;
        }
    }
    if(!strcmp(p[0],"login")){
        char *pw=getenv("RAIL_PASSWORD");
        if(strcmp(p[1],"admin")||strcmp(p[2],pw?pw:"Rail@123")){
            MESSAGE(401,"Incorrect username or password."); return;
        }
        unsigned char bytes[32];
        if(!random_token(bytes)){ MESSAGE(500,"Could not start session."); return; }
        for(int i=0;i<32;i++) sprintf(session+i*2,"%02x",bytes[i]);
        expires=time(NULL)+28800;
        char cookie[200];
        snprintf(cookie,sizeof cookie,"Set-Cookie: rail=%s; Path=/; HttpOnly; SameSite=Strict\r\n",session);
        reply(fd,200,"text/plain","ok",cookie); return;
    }
    char *cookie=find_header(headers,"\r\nCookie: ");
    char *token=cookie?strstr(cookie,"rail="):NULL;
    if(!token || !session[0] || time(NULL)>=expires || strncmp(token+5,session,64)){
        MESSAGE(401,"Please sign in again."); return;
    }
    if(!strcmp(p[0],"logout")){
        session[0]=0; reply(fd,200,"text/plain","ok","Set-Cookie: rail=; Max-Age=0; Path=/\r\n"); return;
    }
    Json *out=calloc(1,sizeof *out);
    if(!out){ MESSAGE(500,"Out of memory."); return; }
    char *error=NULL;
    if(!strcmp(p[0],"route")){
        int a=number(p[1]),b=number(p[2]),path[N];
        if(!valid(a)||!valid(b)||a==b) error="Choose two different stations.";
        else {
            int n=route(a,b,number(p[3])==1,path);
            if(!n) error="No open path between these stations.";
            else output_path(out,path,n);
        }
    } else {
        if(strcmp(p[0],"data")){
            Network old=db;
            error=change(p);
            if(!error && !save()) error="Could not save to disk.";
            if(error) db=old;
        }
        if(!error) snapshot(out);
    }

    if(error) MESSAGE(400,error);
    else if(out->failed) MESSAGE(500,"Response too large.");
    else reply(fd,200,"application/json",out->text,"");
    free(out);
}
static void handle(SOCKET fd){
    char request[16384]={0},*end;
    size_t used=0;
    while(!(end=strstr(request,"\r\n\r\n"))){
        int n=(int)recv(fd,request+used,(int)(sizeof request-used-1),0);
        if(n<=0) return;
        used+=n;
    }
    end[2]=0;
    if(!find_header(request,"\r\nHost: localhost:8080\r\n") &&
       !find_header(request,"\r\nHost: 127.0.0.1:8080\r\n")){ MESSAGE(403,"Local access only"); return; }
    if(!strncmp(request,"POST /api ",10)){
        char *cl=find_header(request,"\r\nContent-Length: ");
        if(!cl || !find_header(request,"\r\nX-Rail: 1\r\n")){ MESSAGE(400,"Invalid request"); return; }
        long size=strtol(cl+18,NULL,10);
        char *body=end+4;
        if(size<1||size>1024 || body-request+size>=16384) return;
        size_t total=(body-request)+size;
        while(used<total){
            int n=(int)recv(fd,request+used,(int)(total-used),0);
            if(n<=0) return;
            used+=n;
        }
        request[total]=0;
        api(fd,request,body); return;
    }
    const char *files[]={"index.html","style.css","app.js"};
    const char *types[]={"text/html","text/css","text/javascript"};
    int i=!strncmp(request,"GET / ",6)?0:!strncmp(request,"GET /style.css ",15)?1:
          !strncmp(request,"GET /app.js ",12)?2:-1;
    if(i<0){ MESSAGE(404,"Missing page"); return; }
    FILE *file=fopen(files[i],"rb");
    if(!file){ MESSAGE(500,"Run from the RailDesk folder."); return; }
    char buf[65536];
    buf[fread(buf,1,sizeof buf-1,file)]=0;
    fclose(file);
    reply(fd,200,types[i],buf,"");
}
int main(void){
    FILE *f=fopen("rail.dat","rb");
    if(f){
        if(fread(&db,sizeof db,1,f)!=1){ fprintf(stderr,"Invalid rail.dat\n"); return 1; }
        fclose(f);
    } else seed();
    if(!start_sockets()) return 1;
    SOCKET server=socket(AF_INET,SOCK_STREAM,0);
    if(server==INVALID_SOCKET){ puts("Could not create a socket."); return 1; }
#ifdef _WIN32
    BOOL exclusive=TRUE;
    setsockopt(server,SOL_SOCKET,SO_EXCLUSIVEADDRUSE,(const char*)&exclusive,sizeof exclusive);
#else
    int reuse=1;
    setsockopt(server,SOL_SOCKET,SO_REUSEADDR,&reuse,sizeof reuse);
#endif
    struct sockaddr_in addr={0};
    addr.sin_family=AF_INET;
    addr.sin_addr.s_addr=htonl(INADDR_LOOPBACK);
    addr.sin_port=htons(8080);
    if(bind(server,(struct sockaddr*)&addr,sizeof addr)||listen(server,16)){
        puts("Cannot use port 8080. Check whether RailDesk is already running.");
        closesocket(server);
        return 1;
    }
    puts("RailDesk is running at http://127.0.0.1:8080/");
    puts("Keep this window open. Press Ctrl+C to stop.");
    open_site();
    for(;;){
        SOCKET fd=accept(server,NULL,NULL);
        if(fd==INVALID_SOCKET) break;
        timeout_socket(fd);
        handle(fd);
        closesocket(fd);
    }
    closesocket(server);
    return 0;
}
