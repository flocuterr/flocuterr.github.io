---
title: [Variational Inference@2] What is data aquision and the correspondence between variational inference and neural network
homeTitle: [Variational Inference@2] What is data aquision， latent variables and the correspondence between variational inference and neural network
date: 2016-12-13
---
<span id="board-page" hidden></span>
**参考资料**：
- [1] https://www.youtube.com/watch?v=laaBLUxJUMY

> 在神经网络训练的过程中，数据是必要的，我们理所当然地采集数据，处理数据，使用数据，却很少停下来思考，采集数据的行为本质上是在干什么。

# 从随机采样的角度理解数据采集是一种什么样的过程

现在假设你在拍一张猫猫狗狗二分类的数据集，对于同一只猫(或者多只不同的猫)，你拍摄了各个角度的图像，并为其打上“猫”的便签。

可以这样理解这个数据获取的过程：每张图像是高维空间中的一个样本(对于32px × 32px的图像，可以认为图像存在于1024维的空间中)，拍摄的过程就是在这个空间中独立采样的过程，对于拍摄同一只猫的数据采集过程，由于噪声，角度，背景等影响，每次采集的图像是不完全一致的，但是这些图像在高维空间处在相似的位置，在图像空间中有一片区域，这片区域中的图像对应猫这个概念，每次拍摄图像采集数据的过程，本质上是在猫的分布区域中**独立随机采样**的过程。

![alt text](image.png)

# 什么是隐变量(Latent Variable)？
以图像为例，可以直接将32px × 32px的图像放在1024维的空间，用向量进行表示，然而随着图像变大，必须用更高维的空间才能表述出完整的图像。但是直觉上，对于一张猫的图像，无论大小是32×32还是1K × 1K，其所表达的东西都是“猫”这个概念，因此，能否将原始的数据在一个我们不知道的“潜在空间”进行表达？在这个空间中，只用少量几个参数，就可以表达“猫”这个概念，而在这个潜在空间中的向量，我们称之“**隐向量/变量**”。

那么现在，数据采集过程变成了什么呢？**从潜在空间分布$p(z)$中选择一个隐向量$z$，通过某种映射，将其返回人类可以认知到的概念$x$**。比如，对于猫狗二分类的例子，就是在潜在空间中，选取一个隐向量，经过某种方式(比如神经网络)，将这个隐向量与“猫”这个概念连接起来(分类角度)，或者是与“猫的图像”联系起来(生成角度)。那么现在有个问题，输入为隐变量$z$时，输出应该是是完全确定的，还是具有一定的随机性呢？由于在隐变量获取过程中，我们是将高维数据压缩为一个低维的隐变量，因此若直接根据隐变量输出一个确定的值，就不能反映原始数据的多样性，因此我们输出的不再是确定的值$x$,而是转为输出一个分布，但是神经网络接收相同输入的情况下，输出通常是确定的值，因此我们采样参数化方法，输出确定的参数，例如假设$x$服从多元高斯分布，我们就将输出定义为均值与方差，这个只需从分布中随机采样，即可表示不同的数据$x$。

整个映射过程可以写为给定隐变量$z$,观察到对应数据$x$的可能性：$$p(x|z)$$对于已采集的数据，要最大化输出$p(x|z)$在此处的概率。同时可以定义$x$与$z$同时发生的概率$$p(x,z)=p(z)p(x|z)$$

对于输出单个或几个值的输出，这种方法是合理的，即从隐变量出发，获得所求输出的分布均值与方差，比如输出类别为猫的概率，此时为一维分布；输出某个作物的C，P，K元素含量，此时输出为3为空间中的3个均值与3×3的协方差矩阵。那么如果生成的是100×100大小的图像呢？按照这种方法，就需要输出10000个均值，加有10000×10000个数值的协方差矩阵，这显然是不现实的。

由于主要的问题是在协方差矩阵上，一种常见的假设方法是“各向同性假设”，即假设在所有方向上的方差均为0，那么协方差矩阵就可以予以忽略。(或者各向同性高斯分布？)

# 如何训练模型$p_\theta(x|z)$

解释一下为什么模型(decoder)称为$p_\theta(x|z)$, 输入为隐变量$z$,输出为所有维度的均值$\mu$, 将均值$\mu$带入高斯分布中得到$p(x|z)$，即在给定$z$下，取得数据$x$的可能性。由于输入$z$的维度是较少的，因此为了尽量不损失其表达能力，$z$同时具有均值与方差。

我们的目标是让模型在真实数据$x_i$处的概率$p_\theta(x_i)$尽可能大，假设真实数据服从分布$p_{data}(x)$,模型输出为$p_{model}(x)$, 使用KL散度来衡量两个分布之间的距离$$KL(p_{data}||p_{model})$$优化的目标就是最小化这个距离。为了方便表示，将$p_{data}(x)$简化为$p(x)$,将$p_{model}(x)$简化为$p_\theta(x)$。$$KL[p(x)||p_\theta(x)]=\sum_x^{states}p(x)\cdot \log \frac{p(x)}{p_\theta(x)}$$

对公式进行如下变化:$$\begin{align}KL[p(x)||p_\theta(x)]&=\sum_x^{states}p(x)\cdot \log \frac{p(x)}{p_\theta(x)}\\&=\sum p(x)\log p(x)-\sum p(x)\log p_\theta (x)\end{align}$$第一项是数据分布的熵，为固定值，与参数$\theta$无关，因此优化目标变为$$\max \sum p(x)\log p_\theta (x)$$ 模型应为更常出现的值$p(x)$赋予更高的概率$p_\theta(x)$。

真实的$p(x)$是得不到的，但是我们手上有采集的数据集$\{x1,...,x_n\}$,假设每次采集完全独立，可以使用已采集的数据集近似真实数据的概率，$$\sum p(x)\log p_\theta (x)\approx \frac{1}{N}\sum_{i=1}^N\log p_\theta (x_k)$$

为了求得$p_\theta(x_j)$,我们需要对所有可能的取值$z$进行积分$$p_\theta (x_j)=\int p_\theta(x_j|z_i)p(z_i)dz$$一种简单的替代方式是对潜在空间进行多次采样，求得每个采样下的值$p(x_j|z_i)$,然后取平均值作为$p_\theta(x_j)$,通过反向传播进行优化。

但是对于复杂数据，潜在空间的维度数不可避免地增多，此时再进行足够多的采样是十分低效且计算量庞大的。一个简单的例子是，为了尽可能充分采样，需要在单个维度采样1000次，如果有10个维度，那么就需要采样$1000^{10}$次。

但是直觉上，并不是空间中的所有位置都是有价值的，真正与合理的输出对应的隐向量，往往只在空间中的一小片区域。随机采样很难采样到这些小区域。为此引入重要性采样(Importance Sampling)。对于重要的区域(占比10%)采样50%，对于不重要的区域(占比90%)采样50%，然后加权平均$$p(x_i|z)=\frac{1}{2}\Big(p(x_i|z_{important})\cdot \frac{0.1}{0.5}+p(x_i|z_{no-important})\cdot \frac{0.9}{0.5}\Big)$$

此时有一个问题，如何知道在哪些部分进行重要性采样呢？毕竟，我们本身并不知道隐变量的分布。变分推断提出，使用一个神经网络作为引导，这个网络学习潜在空间中哪些区域很可能生成了某个具体的数据点$x_j$，即$q_\theta(z|x_j)$![alt text](image-1.png)

该网络预测了潜空间的分布，告诉我们应当重点关注那些产生特点观测结果的区域。因此整个链路可以表达如下：![alt text](image-2.png)

因此与其盲目地从先验$z$进行采样，不如直接从这个新的$q_\theta(z|x_i)$中进行采样,每次采样针对特定的输入。原本的$p(z)$可以进行替换$$p_\theta(x_j)=\sum p_\theta(x_j|z_i)p(z_i)=\sum p_\theta(x_j|z_i)q_\theta(z_i|x_j)$$但是实际上$p_\theta(z_i)\ne q_\theta(z_i|x_j)$,因此直接替换是不能画等号的，因此采用下面的变换：$$p_\theta(x_j)=\sum p_\theta(x_j|z_i)p(z_i)=\sum p_\theta(x_j|z_i)\frac{p_\theta(z_i)}{q_\theta(z_i|x_j)}q_\theta(z_i|x_j)$$该公式可解释为，从分布$q_\theta(z|x_j)$中进行采样，计算在潜在向量$z_i$下的取得数据$x_j$的概率$p_\theta(x_j|z_i)$,并根据$\frac{p_\theta(z_i)}{q_\theta(z_i|x_j)}$调整采样偏差。

将公式写为期望的形式$$\begin{align}p_\theta(x_j)&=\mathbb{E}_{z\sim q_\theta(z|x_j)}\Big[p_\theta(x_j|z_i)\frac{p_\theta(z_i)}{q_\theta(z_i|x_j)}\Big]\\ \log p_\theta(x_j)&= \log \mathbb{E}_{z\sim q_\theta(z|x_j)}\Big[p_\theta(x_j|z_i)\frac{p_\theta(z_i)}{q_\theta(z_i|x_j)}\Big]\end{align}$$

由于在0-1之间，log函数斜率很大，因此，每次采样都会对最终的输出产生较大的影响，同时每个样本都需要等待所有采样计算完成后，才能够计算结果的加权平均值，再取log。如果调换求期望和log的顺序，那么log处理的值可取的范围就会变大，不会一直小于0，且时针对每个样本来计算，而不是整体，求和后会更加具有稳定性，同时能并行处理样本(相关证明可以参考AI)。
根据Jensen's inequality $$\log \mathbb{E}[x]\ge \mathbb{E}[\log x]$$![alt text](image-3.png)$$\log \mathbb{E}_{z\sim q_\theta(z|x_j)}\Big[p_\theta(x_j|z_i)\frac{p_\theta(z_i)}{q_\theta(z_i|x_j)}\Big]\ge \mathbb{E}_{z\sim q_\theta(z|x_j)}\log \Big[p_\theta(x_j|z_i)\frac{p_\theta(z_i)}{q_\theta(z_i|x_j)}\Big]$$

该公式提供了数据对数概率的下界，称为ELBO，通过最大化证据下界就可以最大化原来的概率$$\mathbb{E}_{z\sim q_\theta(z|x_j)}\log \Big[p_\theta(x_j|z_i)\frac{p_\theta(z_i)}{q_\theta(z_i|x_j)}\Big]=\mathbb{E}_{z\sim q_\theta(z|x_j)}\log [p_\theta(x_j|z_i)]-\mathbb{E}_{z\sim q_\theta(z|x_j)}\Big[\log \frac{p_\theta(z_i)}{q_\theta(z_i|x_j)}\Big]$$

第一项为准确性，模型预测地越准，值越大；第二项为KL散度的负值，防止两个分布差距过大，避免模型知识记住了答案。 确保潜空间是平滑的。

回到最初的优化目标$$\sum p(x)\log p_\theta (x)\approx \frac{1}{N}\sum_{i=1}^N\log p_\theta (x_k)$$

对于任意的变量$x_k$, 都有$$\log p_\theta(x_k)\ge ELBO(x_k)$$因此$$\max \frac{1}{N}\sum_{i=1}^N\log p_\theta (x_k) \ge \frac{1}{N}\sum_{i=1}^N ELBO(x_k)$$

## **编码器是如何优化的呢？**

根据贝叶斯原理
$$  
\begin{aligned}  
\mathrm{ELBO}  
&=\mathbb E_{q_\phi(z|x)}  
\left[  
\log\frac{p_\theta(x,z)}{q_\phi(z|x)}  
\right]\\  
&=\mathbb E_{q_\phi(z|x)}  
\left[  
\log\frac{p_\theta(z|x)p_\theta(x)}  
{q_\phi(z|x)}  
\right]\\  
&=\log p_\theta(x)  
+\mathbb E_{q_\phi(z|x)}  
\left[  
\log\frac{p_\theta(z|x)}  
{q_\phi(z|x)}  
\right]\\  
&=\log p_\theta(x)  
-D_{\mathrm{KL}}  
\left(q_\phi(z|x)\parallel p_\theta(z|x)\right)  
\end{aligned}  $$
整理得到
$$  
\boxed{  
\log p_\theta(x)  
=  
\mathrm{ELBO}  
+  
D_{\mathrm{KL}}  
(q_\phi(z|x)\parallel p_\theta(z|x))  
}  $$

对于固定的解码器参数 $\theta$：

$$  
\begin{aligned}  
\max_\phi\mathrm{ELBO}  
\iff  
\min_\phi D_{\mathrm{KL}}  
(q_\phi(z|x)\parallel p_\theta(z|x))  
\end{aligned}  
$$

因此，我们最开始为了提高采样效率而引入的神经网络，在最大化 ELBO 的过程中，实际上正在学习近似真实的后验分布。

因此编码器也被称为推断网络（Inference Network）。

通常会根据当前参数，分别计算编码器与解码器参数梯度，同时更新。也可以分阶段更新，先编码器与解码器交替进行。