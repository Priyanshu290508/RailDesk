/* The station array index is a stable vertex ID. Zero means an unused slot. */
#define N 64
#define T 128
typedef struct { char code[7], name[41]; int x,y; } Station;
typedef struct { int km, minutes, closed; } Edge;
typedef struct { int number, departure, count, stop[N]; char name[41]; } Train;
typedef struct {
    Station station[N];
    Edge edge[N][N];
    Train train[T];
} Network;
static Network db;

/* Dijkstra on the active, undirected track graph. Store the path in travel order. */
static int route(int start,int end,int fastest,int path[]){
    int cost[N], parent[N], used[N]={0};
    for(int i=0;i<N;i++) cost[i]=INT_MAX;
    cost[start]=0;
    for(;;){
        int u=-1;
        for(int i=1;i<N;i++)
            if(!used[i] && cost[i]<INT_MAX && (u<0 || cost[i]<cost[u])) u=i;
        if(u<0) return 0;
        if(u==end) break;
        used[u]=1;
        for(int v=1;v<N;v++){
            Edge e=db.edge[u][v];
            if(!e.km || e.closed) continue;
            int next=cost[u]+(fastest?e.minutes:e.km);
            if(next<cost[v]) { cost[v]=next; parent[v]=u; }
        }
    }
    int n=0;
    for(int v=end; ;v=parent[v]){
        path[n++]=v;
        if(v==start) break;
    }
    for(int i=0;i<n/2;i++){
        int tmp=path[i]; path[i]=path[n-1-i]; path[n-1-i]=tmp;
    }
    return n;
}
static void link_pair(int a,int b,int km,int min,int closed){
    db.edge[a][b]=db.edge[b][a]=(Edge){km,min,closed};
}
static void seed(void){
    Station stations[]={
        {"","",0,0},{"ADI","Ahmedabad",14,19},{"BRC","Vadodara",29,39},
        {"ST","Surat",29,67},{"BVI","Borivali",44,84},{"MMCT","Mumbai Central",65,84},
        {"RTM","Ratlam",56,19},{"DHD","Dahod",44,39},{"BSL","Bhusaval",75,51},
        {"NK","Nashik Road",75,70},{"INDB","Indore",86,19}
    };
    memcpy(db.station,stations,sizeof stations);
    link_pair(1,2,100,85,0); link_pair(2,3,130,100,0);
    link_pair(3,4,233,155,0); link_pair(4,5,30,40,0);
    link_pair(2,7,148,145,0); link_pair(7,6,114,100,0);
    link_pair(6,10,135,130,0); link_pair(10,8,330,310,0);
    link_pair(8,9,257,210,0); link_pair(9,5,171,165,0);
    link_pair(3,8,335,300,0); link_pair(1,6,390,245,0);
    Train services[]={
        {12934,365,5,{1,2,3,4,5},"Karnavati Express"},
        {19019,435,6,{5,4,3,2,7,6},"Western Express"},
        {22944,495,4,{10,8,9,5},"Malwa Link"},
        {19045,570,3,{3,8,9},"Tapti Express"},
        {12931,860,5,{5,4,3,2,1},"Gujarat Intercity"},
        {19310,1090,4,{10,6,7,2},"Narmada Express"}
    };
    memcpy(db.train,services,sizeof services);
}
static int save(void){
    FILE *f=fopen("rail.tmp","wb");
    if(!f) return 0;
    int ok=fwrite(&db,sizeof db,1,f)==1;
    if(fclose(f)!=0 || !ok) return 0;
#ifdef _WIN32
    return MoveFileExA("rail.tmp","rail.dat",MOVEFILE_REPLACE_EXISTING|MOVEFILE_WRITE_THROUGH)!=0;
#else
    return rename("rail.tmp","rail.dat")==0;
#endif
}
static int valid(int id){ return id>0 && id<N && db.station[id].code[0]; }
static int label(char *s,int max){
    if(!isalnum((unsigned char)*s) || strlen(s)>(size_t)max) return 0;
    for(;*s;s++) if(!isalnum((unsigned char)*s) && !strchr(" .()-",*s)) return 0;
    return 1;
}
static int number(char *s){
    if(!*s || strlen(s)>6 || strspn(s,"0123456789")!=strlen(s)) return -1;
    return atoi(s);
}
/* Commands use numeric IDs and restricted ASCII names. Validate before committing. */
static char *change(char **p){
    int a=number(p[1]), b=number(p[2]), c=number(p[3]), d=number(p[4]);
    if(!strcmp(p[0],"station")){
        if(a==0){
            for(a=1;a<N && valid(a);a++);
            if(a==N) return "Station limit reached.";
        } else if(!valid(a)) return "Unknown station.";
        if(!label(p[2],6) || strspn(p[2],"ABCDEFGHIJKLMNOPQRSTUVWXYZ")!=strlen(p[2])
           || !label(p[3],40)) return "Check station code and name.";
        int y=number(p[5]);
        if(d<6 || d>94 || y<8 || y>90) return "Check map coordinates.";
        for(int i=1;i<N;i++) if(i!=a && valid(i)){
            if(!strcmp(db.station[i].code,p[2])) return "Station code already exists.";
            if(abs(db.station[i].x-d)<10 && abs(db.station[i].y-y)<14)
                return "Too close to another station. Choose another position.";
        }
        Station *s=&db.station[a];
        strcpy(s->code,p[2]); strcpy(s->name,p[3]); s->x=d; s->y=y;
    } else if(!strcmp(p[0],"removeStation")){
        if(!valid(a)) return "Unknown station.";
        for(int i=1;i<N;i++) if(db.edge[a][i].km) return "Remove connecting tracks first.";
        db.station[a]=(Station){0};
    } else if(!strcmp(p[0],"track") || !strcmp(p[0],"removeTrack")){
        if(!valid(a)||!valid(b)||a==b) return "Choose two different stations.";
        if(p[0][0]=='r'){
            for(int i=0;i<T;i++){
                Train *t=&db.train[i];
                for(int j=1;j<t->count;j++){
                    int x=t->stop[j-1],y=t->stop[j];
                    if((x==a&&y==b)||(x==b&&y==a)) return "Replan or delete trains using this track first.";
                }
            }
            link_pair(a,b,0,0,0);
        } else {
            int closed=number(p[5]);
            if(c<1||c>9999||d<1||d>1440||closed<0||closed>1) return "Check track values.";
            if(!strcmp(p[6],"new")&&db.edge[a][b].km) return "Track already exists.";
            link_pair(a,b,c,d,closed);
        }
    } else if(!strcmp(p[0],"train")||!strcmp(p[0],"removeTrain")){
        int i=0;
        while(i<T && db.train[i].number!=a) i++;
        if(i==T || a<0) return "No matching service or timetable full.";
        if(!strcmp(p[0],"removeTrain")) db.train[i]=(Train){0};
        else {
            int end=number(p[5]), dep=number(p[6]);
            if(b<1||b>99999||!label(p[3],40)||!valid(d)||!valid(end)||d==end||dep<0||dep>=1440)
                return "Check train details and choose different stations.";
            for(int j=0;j<T;j++) if(j!=i && db.train[j].number==b) return "Train number already used.";
            Train t={.number=b,.departure=dep};
            strcpy(t.name,p[3]);
            t.count=route(d,end,number(p[7])==1,t.stop);
            if(!t.count) return "No open path between these stations.";
            db.train[i]=t;
        }
    } else return "Invalid action.";
    return NULL;
}
