#define _CRT_SECURE_NO_WARNINGS
#ifndef _WIN32
#define _POSIX_C_SOURCE 200809L
#endif
#ifdef _WIN32
#include <windows.h>
#endif
#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <limits.h>
#include <ctype.h>
#include "network.h"
int main(void){
    int path[N];
    seed();
    assert(route(1,5,0,path)==5 && path[2]==3);
    assert(route(1,6,0,path)==4 && path[2]==7);
    assert(route(1,6,1,path)==2);
    assert(change((char*[]){"removeTrack","1","2","",""}));
    assert(change((char*[]){"station","0","ADI","Example","10","70"}));
    assert(!change((char*[]){"track","1","2","100","85","1","edit"}));
    assert(route(1,5,0,path)>0 && path[1]==6);
    assert(db.train[0].stop[1]==2);
    assert(!change((char*[]){"train","12934","12934","Replanned","1","5","365","0"}));
    assert(db.train[0].stop[1]==6);
    db.edge[1][6].closed=1;
    assert(route(1,5,0,path)==0);
    (void)save;
    puts("All routing and validation tests passed.");
}
