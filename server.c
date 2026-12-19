#define _CRT_SECURE_NO_WARNINGS
#ifndef _WIN32
#define _POSIX_C_SOURCE 200809L
#endif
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
static void reply_raw(SOCKET fd,int status,const char *type,const char *body,int len,const char *cache,const char *extra){
    char header[768];
    int n=snprintf(header,sizeof header,"HTTP/1.1 %d %s\r\nContent-Type: %s\r\n"
        "Connection: close\r\nCache-Control: %s\r\n%sContent-Length: %d\r\n\r\n",
        status,status==200?"OK":"Error",type,cache,extra,len);
    if(n>0 && n<(int)sizeof header && send_all(fd,header,n)) send_all(fd,body,len);
}
static void reply(SOCKET fd,int status,const char *type,const char *body,const char *extra){
    char full[96];
    snprintf(full,sizeof full,"%s; charset=utf-8",type);
    reply_raw(fd,status,full,body,(int)strlen(body),"no-store",extra);
}
#define MESSAGE(status,msg) reply(fd,status,"text/plain",msg,"")
static void send_redirect(SOCKET fd,const char *location){
    char header[256];
    int n=snprintf(header,sizeof header,"HTTP/1.1 302 Found\r\nLocation: %s\r\n"
        "Connection: close\r\nCache-Control: no-store\r\nContent-Length: 0\r\n\r\n",location);
    if(n>0 && n<(int)sizeof header) send_all(fd,header,n);
}
static void send_file(SOCKET fd,const char *path,const char *type,const char *cache){
    FILE *file=fopen(path,"rb");
    if(!file){ MESSAGE(500,"Run from the RailDesk folder."); return; }
    if(fseek(file,0,SEEK_END)!=0){ fclose(file); MESSAGE(500,"Could not read file."); return; }
    long size=ftell(file);
    if(size<0 || size>4194304L){ fclose(file); MESSAGE(500,"Invalid file size."); return; }
    rewind(file);
    char *buf=malloc((size_t)size+1);
    if(!buf){ fclose(file); MESSAGE(500,"Out of memory."); return; }
    size_t read_bytes=size?fread(buf,1,(size_t)size,file):0;
    fclose(file);
    if(read_bytes!=(size_t)size){ free(buf); MESSAGE(500,"Could not read file."); return; }
    buf[size]=0;
    reply_raw(fd,200,type,buf,(int)size,cache,"");
    free(buf);
}
static int is_authed(char *headers){
    char *cookie=find_header(headers,"\r\nCookie: ");
    char *token=cookie?strstr(cookie,"rail="):NULL;
    return token && session[0] && time(NULL)<expires && !strncmp(token+5,session,64);
}
static int host_allowed(char *headers){
    if(!find_header(headers,"\r\nHost: ")) return 0;
#ifdef _WIN32
    if(!getenv("PORT")){
        return find_header(headers,"\r\nHost: localhost:8080\r\n") ||
               find_header(headers,"\r\nHost: 127.0.0.1:8080\r\n");
    }
#endif
    return 1;
}
static int listen_port(void){
#ifdef _WIN32
    int port=8080;
#else
    int port=10000;
#endif
    const char *env=getenv("PORT");
    if(env && *env){
        char *end=NULL;
        long parsed=strtol(env,&end,10);
        if(end!=env && *end=='\0' && parsed>=1 && parsed<=65535) port=(int)parsed;
    }
    return port;
}
static int query_param(const char *query,const char *key,char *out,size_t cap){
    if(!query || !*query || !cap) return 0;
    size_t klen=strlen(key);
    for(const char *p=query;*p;){
        const char *amp=strchr(p,'&');
        size_t len=amp?(size_t)(amp-p):strlen(p);
        if(len>klen && !strncmp(p,key,klen) && p[klen]=='='){
            size_t vlen=len-klen-1;
            if(vlen>=cap) vlen=cap-1;
            memcpy(out,p+klen+1,vlen);
            out[vlen]=0;
            return 1;
        }
        if(!amp) break;
        p=amp+1;
    }
    return 0;
}
static void output_path(Json *out,int *path,int n){
    append(out,"[");
    for(int i=0;i<n;i++) append(out,"%s%d",i?",":"",path[i]);
    append(out,"]");
}
static void append_topology(Json *out){
    append(out,"\"stations\":[");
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
    append(out,"]");
}
/* Only validated labels and numbers enter this JSON response. */
static void snapshot(Json *out){
    append(out,"{");
    append_topology(out);
    append(out,",\"trains\":[");
    int comma=0;
    for(int i=0;i<T;i++){
        Train *t=&db.train[i];
        if(!t->number) continue;
        append(out,"%s[%d,\"%s\",%d,",comma++?",":"",t->number,t->name,t->departure);
        output_path(out,t->stop,t->count);
        append(out,"]");
    }
    append(out,"]}");
}
/* Read-only public summary for the landing page; exposes no credentials or admin data. */
static void public_snapshot(Json *out,int authed){
    int stations=0,tracks=0,open_tracks=0,trains=0;
    long distance=0;
    for(int i=1;i<N;i++) if(valid(i)) stations++;
    for(int i=1;i<N;i++) for(int j=i+1;j<N;j++){
        Edge e=db.edge[i][j];
        if(e.km){
            tracks++;
            if(!e.closed) open_tracks++;
            distance+=e.km;
        }
    }
    for(int i=0;i<T;i++) if(db.train[i].number) trains++;
    append(out,"{\"authenticated\":%s,\"stats\":{\"stations\":%d,\"tracks\":%d,"
        "\"openTracks\":%d,\"trains\":%d,\"distanceKm\":%ld},",
        authed?"true":"false",stations,tracks,open_tracks,trains,distance);
    append_topology(out);
    append(out,"}");
}
static char *public_route(Json *out,const char *query){
    char from_s[16]={0},to_s[16]={0},mode_s[16]={0};
    query_param(query,"from",from_s,sizeof from_s);
    query_param(query,"to",to_s,sizeof to_s);
    query_param(query,"mode",mode_s,sizeof mode_s);
    int a=number(from_s),b=number(to_s),fast=number(mode_s)==1,path[N];
    if(!valid(a)||!valid(b)||a==b) return "Choose two different stations.";
    int n=route(a,b,fast,path);
    if(!n) return "No open path between these stations.";
    int km=0,minutes=0;
    for(int i=1;i<n;i++){
        Edge e=db.edge[path[i-1]][path[i]];
        km+=e.km;
        minutes+=e.minutes;
    }
    append(out,"{\"path\":");
    output_path(out,path,n);
    append(out,",\"km\":%d,\"minutes\":%d}",km,minutes);
    return NULL;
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
    if(!is_authed(headers)){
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
    if(!host_allowed(request)){ MESSAGE(403,"Forbidden host"); return; }
    char *sp1=strchr(request,' '),*sp2=sp1?strchr(sp1+1,' '):NULL;
    if(!sp1 || !sp2){ MESSAGE(400,"Invalid request"); return; }
    char path[256]={0};
    size_t tlen=(size_t)(sp2-(sp1+1));
    if(tlen>=sizeof path){ MESSAGE(400,"Request URI too long"); return; }
    memcpy(path,sp1+1,tlen);
    char *query=strchr(path,'?');
    if(query) *query++=0;
    if(!strncmp(request,"POST ",5) && !strcmp(path,"/api")){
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
    if(strncmp(request,"GET ",4)){ MESSAGE(405,"Method not allowed"); return; }
    int authed=is_authed(request);
    if(!strcmp(path,"/")) send_file(fd,"landing.html","text/html; charset=utf-8","no-store");
    else if(!strcmp(path,"/login")){
        if(authed) send_redirect(fd,"/dashboard");
        else send_file(fd,"index.html","text/html; charset=utf-8","no-store");
    } else if(!strcmp(path,"/dashboard")){
        if(!authed) send_redirect(fd,"/login");
        else send_file(fd,"index.html","text/html; charset=utf-8","no-store");
    } else if(!strcmp(path,"/landing.css")) send_file(fd,"landing.css","text/css; charset=utf-8","no-store");
    else if(!strcmp(path,"/landing.js")) send_file(fd,"landing.js","text/javascript; charset=utf-8","no-store");
    else if(!strcmp(path,"/style.css")) send_file(fd,"style.css","text/css; charset=utf-8","no-store");
    else if(!strcmp(path,"/app.js")) send_file(fd,"app.js","text/javascript; charset=utf-8","no-store");
    else if(!strcmp(path,"/fonts/instrument-serif.woff2")) send_file(fd,"fonts/instrument-serif.woff2","font/woff2","public, max-age=86400");
    else if(!strcmp(path,"/fonts/instrument-serif-italic.woff2")) send_file(fd,"fonts/instrument-serif-italic.woff2","font/woff2","public, max-age=86400");
    else if(!strcmp(path,"/favicon.ico")) send_all(fd,"HTTP/1.1 204 No Content\r\nConnection: close\r\nContent-Length: 0\r\n\r\n",57);
    else if(!strcmp(path,"/api/public") || !strcmp(path,"/api/public/stats") || !strcmp(path,"/api/public/route")){
        Json *out=calloc(1,sizeof *out);
        if(!out){ MESSAGE(500,"Out of memory."); return; }
        char *err=NULL;
        if(!strcmp(path,"/api/public/route")) err=public_route(out,query);
        else public_snapshot(out,authed);
        if(err) MESSAGE(400,err);
        else if(out->failed) MESSAGE(500,"Response too large.");
        else reply(fd,200,"application/json",out->text,"");
        free(out);
    } else MESSAGE(404,"Missing page");
}
int main(void){
    FILE *f=fopen("rail.dat","rb");
    if(f){
        if(fread(&db,sizeof db,1,f)!=1){
            fprintf(stderr,"Invalid rail.dat\n");
            fflush(stderr);
            fclose(f);
            return 1;
        }
        fclose(f);
    } else seed();
    if(!start_sockets()) return 1;
    SOCKET server=socket(AF_INET,SOCK_STREAM,0);
    if(server==INVALID_SOCKET){
        fprintf(stderr,"Could not create a socket.\n");
        fflush(stderr);
        return 1;
    }
#ifdef _WIN32
    BOOL exclusive=TRUE;
    setsockopt(server,SOL_SOCKET,SO_EXCLUSIVEADDRUSE,(const char*)&exclusive,sizeof exclusive);
#else
    int reuse=1;
    setsockopt(server,SOL_SOCKET,SO_REUSEADDR,&reuse,sizeof reuse);
#endif
    int port=listen_port();
    struct sockaddr_in addr={0};
    addr.sin_family=AF_INET;
    addr.sin_addr.s_addr=htonl(INADDR_ANY);
    addr.sin_port=htons((unsigned short)port);
    if(bind(server,(struct sockaddr*)&addr,sizeof addr)||listen(server,16)){
        fprintf(stderr,"Cannot listen on port %d. Check whether RailDesk is already running.\n",port);
        fflush(stderr);
        closesocket(server);
        return 1;
    }
    printf("RailDesk is running on 0.0.0.0:%d\n",port);
    fflush(stdout);
#ifdef _WIN32
    printf("Local address: http://127.0.0.1:%d/\nKeep this window open. Press Ctrl+C to stop.\n",port);
    fflush(stdout);
    open_site(port);
#endif
    for(;;){
        SOCKET fd=accept(server,NULL,NULL);
        if(fd==INVALID_SOCKET){
#ifndef _WIN32
            if(errno==EINTR) continue;
            perror("accept");
            fflush(stderr);
#endif
            break;
        }
        timeout_socket(fd);
        handle(fd);
        closesocket(fd);
    }
    closesocket(server);
    return 0;
}
