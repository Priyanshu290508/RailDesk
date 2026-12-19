#ifndef RAIL_PLATFORM_H
#define RAIL_PLATFORM_H

/* Keep the OS calls separate from the HTTP and railway logic. */
#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <windows.h>
#include <shellapi.h>
#if defined(_MSC_VER) || defined(__MINGW64_VERSION_MAJOR)
#include <bcrypt.h>
#endif

static void stop_sockets(void){ WSACleanup(); }
static int start_sockets(void){
    WSADATA data;
    int result=WSAStartup(MAKEWORD(2,2),&data);
    if(result){
        fprintf(stderr,"Winsock startup failed (%d).\n",result);
        return 0;
    }
    atexit(stop_sockets);
    return 1;
}
static void timeout_socket(SOCKET fd){
    DWORD ms=3000;
    setsockopt(fd,SOL_SOCKET,SO_RCVTIMEO,(const char*)&ms,sizeof ms);
    setsockopt(fd,SOL_SOCKET,SO_SNDTIMEO,(const char*)&ms,sizeof ms);
}
static int random_token(unsigned char *dest){
#if defined(_MSC_VER) || defined(__MINGW64_VERSION_MAJOR)
    return BCryptGenRandom(NULL,dest,32,BCRYPT_USE_SYSTEM_PREFERRED_RNG)==0;
#else
    typedef LONG (WINAPI *BCryptGenRandomFn)(PVOID,PUCHAR,ULONG,ULONG);
    HMODULE mod=LoadLibraryA("bcrypt.dll");
    if(!mod) return 0;
    BCryptGenRandomFn fn=(BCryptGenRandomFn)(void*)GetProcAddress(mod,"BCryptGenRandom");
    int ok=fn && fn(NULL,dest,32,0x00000002)==0;
    FreeLibrary(mod);
    return ok;
#endif
}
static void open_site(void){
    if((INT_PTR)ShellExecuteA(NULL,"open","http://127.0.0.1:8080/",NULL,NULL,SW_SHOWNORMAL)<=32)
        puts("Open the address above in your browser.");
}
#else
/* Portable test build for checking the shared server logic with GCC. */
#include <arpa/inet.h>
#include <signal.h>
#include <unistd.h>
#include <sys/time.h>
typedef int SOCKET;
#define INVALID_SOCKET (-1)
#define closesocket close
static int start_sockets(void){ signal(SIGPIPE,SIG_IGN); return 1; }
static void timeout_socket(SOCKET fd){
    struct timeval tv={3,0};
    setsockopt(fd,SOL_SOCKET,SO_RCVTIMEO,&tv,sizeof tv);
    setsockopt(fd,SOL_SOCKET,SO_SNDTIMEO,&tv,sizeof tv);
}
static int random_token(unsigned char *dest){
    FILE *f=fopen("/dev/urandom","rb");
    if(!f) return 0;
    int ok=fread(dest,1,32,f)==32;
    fclose(f);
    return ok;
}
static void open_site(void){}
#endif
#endif
