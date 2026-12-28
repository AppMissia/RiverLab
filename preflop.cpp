// Rebuild with: g++ -std=c++17 -O3 -march=native -fopenmp preflop.cpp -o generate
// OMP_NUM_THREADS=2 ./generate > src/showdowns.js
// Exact NLHE class-versus-class showdown counts. No third-party tables.
#include <algorithm>
#include <array>
#include <cassert>
#include <cstdint>
#include <cstdio>
#include <vector>
using namespace std;
using U=uint64_t;
constexpr int N=169;
using Table=array<array<U,N>,N>;
struct Counts { Table wins{},ties{}; };
int high[8192],straight[8192],id[52][52];
int rankBit[52],suit[52];
struct Hand {
    int one=0,two=0,three=0,four=0,colors[4]={};
    void add(int c){
        int b=rankBit[c];
        four|=three&b;three|=two&b;two|=one&b;one|=b;
        colors[suit[c]]|=b;
    }
    int score() const{
        int flush=0;
        for(int m:colors)if(high[m]&15){
            if(straight[m])return 0x800000+straight[m];
            flush=high[m];
        }
        if(four)return 0x700000+(high[four]&0xf0000)+((high[one^four]>>4)&0xf000);
        int t=three?1<<(31-__builtin_clz(three)):0;
        if(t&&(two^t))return 0x600000+high[t]+((high[two^t]>>4)&0xf000);
        if(flush)return 0x500000+flush;
        if(straight[one])return 0x400000+straight[one];
        if(t)return 0x300000+high[t]+((high[one^t]>>4)&0xff00);
        if(two){
            int p=1<<(31-__builtin_clz(two));
            if(p!=two){
                int q=1<<(31-__builtin_clz(two^p));
                return 0x200000+(high[two]&0xff000)+((high[one^p^q]>>8)&0xf00);
            }
            return 0x100000+high[two]+((high[one^two]>>4)&0xfff0);
        }
        return high[one];
    }
};
// A group consists of all combinations of one class with the same final score.
// A card can occur in at most three such combinations. Its multiplicity is
// stored in two bit planes, allowing a dot product via four popcounts.
struct Group {
    U lo,hi;
    int key,value,n,ranks;
    void add(U cards){hi|=lo&cards;lo^=cards;n++;}
    int compatible(const Group& b)const{
        int total=n*b.n;
        if(!(ranks&b.ranks))return total;
        int overlap=__builtin_popcountll(lo&b.lo)+2*(__builtin_popcountll(lo&b.hi)+__builtin_popcountll(hi&b.lo))+4*__builtin_popcountll(hi&b.hi);
        // Identical combinations were subtracted twice.
        return total-overlap+(this==&b?n:0);
    }
};
struct Board {array<int,5> cards;int weight;};
void process(const Board &board,Counts &out){
    Hand base;
    U used=0;
    for(int c:board.cards){base.add(c);used|=U(1)<<c;}
    Group groups[1081];
    int count=0,head[N]={},next[1082];
    for(int i=1;i<52;i++)if(!(used>>i&1)){
        Hand a=base;a.add(i);
        for(int j=0;j<i;j++)if(!(used>>j&1)){
            Hand h=a;h.add(j);
            int v=h.score(),k=id[i][j],idx=head[k];
            while(idx&&groups[idx-1].value!=v)idx=next[idx];
            if(!idx){
                idx=++count;next[idx]=head[k];head[k]=idx;
                groups[idx-1]={0,0,k,v,0,rankBit[i]|rankBit[j]};
            }
            groups[idx-1].add((U(1)<<i)|(U(1)<<j));
        }
    }
    for(int i=0;i<count;i++){
        const Group& a=groups[i];
        for(int j=0;j<=i;j++){
            const Group& b=groups[j];
            int n=board.weight*a.compatible(b);
            if(a.value>b.value)out.wins[a.key][b.key]+=n;
            else if(a.value<b.value)out.wins[b.key][a.key]+=n;
            else{
                out.ties[a.key][b.key]+=n;
                if(i!=j)out.ties[b.key][a.key]+=n;
            }
        }
    }
}
int main(){
    for(int m=1;m<8192;m++){
        if((m&4111)==4111)straight[m]=5;
        for(int r=0;r<=8;r++)if(((m>>r)&31)==31)straight[m]=r+6;
        int shift=16;
        for(int r=12;r>=0&&shift>=0;r--)if(m>>r&1){high[m]|=(r+2)<<shift;shift-=4;}
    }
    for(int i=0;i<52;i++){
        rankBit[i]=1<<(i/4);suit[i]=i%4;
        for(int j=0;j<i;j++){
            int x=12-i/4,y=12-j/4;
            id[i][j]=suit[i]==suit[j]?x*13+y:y*13+x;
        }
    }
    // Suit orbits. Exactly one board has sorted rank masks within each orbit.
    vector<Board> boards;
    int sum=0;
    for(int a=0;a<48;a++)for(int b=a+1;b<49;b++)for(int c=b+1;c<50;c++)
    for(int d=c+1;d<51;d++)for(int e=d+1;e<52;e++){
        Board board{{a,b,c,d,e},24};
        int m[4]={};
        for(int x:board.cards)m[suit[x]]|=rankBit[x];
        if(!is_sorted(m,m+4))continue;
        for(int i=1,k=1;i<4;i++)if(m[i]==m[i-1])board.weight/=++k;else k=1;
        boards.push_back(board);sum+=board.weight;
    }
    assert(boards.size()==134459&&sum==2598960);
    static Counts result;
    #pragma omp parallel
    {
        Counts local;
        #pragma omp for schedule(dynamic,100)
        for(int i=0;i<int(boards.size());i++)process(boards[i],local);
        #pragma omp critical
        for(int i=0;i<N;i++)for(int j=0;j<N;j++){
            result.wins[i][j]+=local.wins[i][j];result.ties[i][j]+=local.ties[i][j];
        }
    }
    Table possible{};
    for(int a=1;a<52;a++)for(int b=0;b<a;b++)for(int c=1;c<52;c++)for(int d=0;d<c;d++)
        if(a!=c&&a!=d&&b!=c&&b!=d)possible[id[a][b]][id[c][d]]++;
    puts("// Generated by preflop.cpp. Upper triangle in matrix order: wins, ties.\nconst showdowns=[");
    for(int i=0;i<N;i++){
        for(int j=i;j<N;j++){
            U w=result.wins[i][j],l=result.wins[j][i],t=result.ties[i][j];
            assert(w+l+t==possible[i][j]*1712304ULL&&t==result.ties[j][i]);
            printf("%u,%u,",unsigned(w),unsigned(t));
        }
        puts("");
    }
    puts("];\nif(typeof module!=='undefined')module.exports=showdowns;");
}
